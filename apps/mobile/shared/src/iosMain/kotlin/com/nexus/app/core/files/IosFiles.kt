@file:OptIn(kotlinx.cinterop.ExperimentalForeignApi::class)
package com.nexus.app.core.files

import kotlinx.cinterop.*
import kotlinx.coroutines.suspendCancellableCoroutine
import platform.CoreGraphics.CGRectMake
import platform.Foundation.*
import platform.PhotosUI.*
import platform.UIKit.*
import platform.UniformTypeIdentifiers.*
import platform.darwin.NSObject
import platform.posix.memcpy
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * Modernized iOS file/photo picker and export helper:
 * - Uses foreground-active UIWindowScene instead of deprecated UIApplication.keyWindow.
 * - Uses PHPickerViewController for photos with automatic HEIC/HEIF -> JPEG conversion.
 * - Uses UIDocumentPickerViewController(forOpeningContentTypes:asCopy:) for documents.
 * - Handles interactive swipe-to-dismiss cancellation via UIAdaptivePresentationControllerDelegate.
 * - Cleans up temporary preview/export files after completion.
 */
class IosFiles : PlatformFiles {
    private var activeDelegate: NSObject? = null

    private fun presenter(): UIViewController {
        val windowScene = UIApplication.sharedApplication.connectedScenes
            .filterIsInstance<UIWindowScene>()
            .firstOrNull { it.activationState == UISceneActivationStateForegroundActive }
            ?: UIApplication.sharedApplication.connectedScenes.filterIsInstance<UIWindowScene>().firstOrNull()
        val keyWindow = windowScene?.windows?.filterIsInstance<UIWindow>()?.firstOrNull { it.isKeyWindow() }
            ?: windowScene?.windows?.filterIsInstance<UIWindow>()?.firstOrNull()
        var controller = keyWindow?.rootViewController ?: error("No active window scene")
        while (controller.presentedViewController != null) {
            controller = controller.presentedViewController!!
        }
        return controller
    }

    override suspend fun select(): SelectedFile? {
        val contentTypes = listOfNotNull(
            UTTypePDF,
            UTTypePNG,
            UTTypeJPEG,
            UTTypePlainText,
            UTType.typeWithIdentifier("com.microsoft.word.doc"),
            UTType.typeWithIdentifier("org.openxmlformats.wordprocessingml.document")
        )
        return selectDocument(contentTypes, validateDocument = true)
    }

    override suspend fun selectImage(): SelectedFile? = suspendCancellableCoroutine { continuation ->
        val config = PHPickerConfiguration().apply {
            selectionLimit = 1
            filter = PHPickerFilter.imagesFilter
        }
        val picker = PHPickerViewController(configuration = config)
        val handler = object : NSObject(), PHPickerViewControllerDelegateProtocol, UIAdaptivePresentationControllerDelegateProtocol {
            private var settled = false
            private fun finish(value: SelectedFile?, error: Throwable? = null) {
                if (settled) return
                settled = true
                activeDelegate = null
                if (!continuation.isActive) return
                if (error != null) continuation.resumeWithException(error) else continuation.resume(value)
            }

            override fun picker(picker: PHPickerViewController, didFinishPicking: List<*>) {
                picker.dismissViewControllerAnimated(true, completion = null)
                val result = didFinishPicking.firstOrNull() as? PHPickerResult
                if (result == null) {
                    finish(null)
                    return
                }
                val provider = result.itemProvider
                val suggestedName = provider.suggestedName ?: "photo"
                when {
                    provider.hasItemConformingToTypeIdentifier(UTTypePNG.identifier) -> {
                        provider.loadDataRepresentationForTypeIdentifier(UTTypePNG.identifier) { data, err ->
                            if (err != null || data == null) finish(null, IllegalStateException("Unable to read selected image."))
                            else finish(SelectedFile("$suggestedName.png", "image/png", data.toByteArray()))
                        }
                    }
                    provider.hasItemConformingToTypeIdentifier(UTTypeJPEG.identifier) -> {
                        provider.loadDataRepresentationForTypeIdentifier(UTTypeJPEG.identifier) { data, err ->
                            if (err != null || data == null) finish(null, IllegalStateException("Unable to read selected image."))
                            else finish(SelectedFile("$suggestedName.jpg", "image/jpeg", data.toByteArray()))
                        }
                    }
                    provider.hasItemConformingToTypeIdentifier(UTTypeImage.identifier) -> {
                        // Convert HEIC/HEIF or other Apple formats to accepted JPEG bytes.
                        provider.loadDataRepresentationForTypeIdentifier(UTTypeImage.identifier) { data, err ->
                            if (err != null || data == null) {
                                finish(null, IllegalStateException("Unable to read selected photo."))
                                return@loadDataRepresentationForTypeIdentifier
                            }
                            val uiImage = UIImage.imageWithData(data)
                            val jpeg = uiImage?.let { UIImageJPEGRepresentation(it, 0.88) }
                            if (jpeg == null) {
                                finish(null, IllegalStateException("Could not convert photo to JPEG."))
                            } else {
                                finish(SelectedFile("$suggestedName.jpg", "image/jpeg", jpeg.toByteArray()))
                            }
                        }
                    }
                    else -> finish(null, IllegalStateException("Unsupported image format."))
                }
            }

            override fun presentationControllerDidDismiss(presentationController: UIPresentationController) {
                finish(null)
            }
        }
        activeDelegate = handler
        picker.delegate = handler
        picker.presentationController?.delegate = handler
        presenter().presentViewController(picker, true, null)
        continuation.invokeOnCancellation { activeDelegate = null }
    }

    private suspend fun selectDocument(contentTypes: List<UTType>, validateDocument: Boolean): SelectedFile? =
        suspendCancellableCoroutine { continuation ->
            val picker = UIDocumentPickerViewController(forOpeningContentTypes = contentTypes, asCopy = true)
            val handler = object : NSObject(), UIDocumentPickerDelegateProtocol, UIAdaptivePresentationControllerDelegateProtocol {
                private var settled = false
                private fun finish(value: SelectedFile?, error: Throwable? = null) {
                    if (settled) return
                    settled = true
                    activeDelegate = null
                    if (!continuation.isActive) return
                    if (error != null) continuation.resumeWithException(error) else continuation.resume(value)
                }

                override fun documentPicker(controller: UIDocumentPickerViewController, didPickDocumentsAtURLs: List<*>) {
                    try {
                        val url = didPickDocumentsAtURLs.firstOrNull() as? NSURL ?: error("No file selected")
                        val attributes = NSFileManager.defaultManager.attributesOfItemAtPath(url.path!!, null)
                        val size = (attributes?.get(NSFileSize) as? NSNumber)?.longLongValue ?: 0
                        require(size in 1..5L * 1024 * 1024) { "Select a file between 1 byte and 5 MB." }
                        val data = NSData.dataWithContentsOfURL(url) ?: error("Unable to read selected file")
                        val name = url.lastPathComponent ?: "attachment"
                        val extension = name.substringAfterLast('.', "").lowercase()
                        val mime = (supportedFileTypes + ("image/webp" to listOf("webp"))).entries
                            .firstOrNull { extension in it.value }?.key ?: error("Unsupported file type")
                        val file = SelectedFile(name, mime, data.toByteArray()).also {
                            if (validateDocument) validateFile(it)
                        }
                        finish(file)
                    } catch (error: Exception) {
                        finish(null, error)
                    }
                }

                override fun documentPickerWasCancelled(controller: UIDocumentPickerViewController) {
                    finish(null)
                }

                override fun presentationControllerDidDismiss(presentationController: UIPresentationController) {
                    finish(null)
                }
            }
            activeDelegate = handler
            picker.delegate = handler
            picker.presentationController?.delegate = handler
            picker.allowsMultipleSelection = false
            presenter().presentViewController(picker, true, null)
            continuation.invokeOnCancellation { activeDelegate = null }
        }

    private fun NSData.toByteArray(): ByteArray {
        val bytes = ByteArray(length.toInt())
        if (bytes.isNotEmpty()) {
            bytes.usePinned { memcpy(it.addressOf(0), this.bytes, length) }
        }
        return bytes
    }

    private fun temporary(file: SelectedFile): NSURL {
        validateFile(file)
        val directory = NSTemporaryDirectory() + "workflow-previews/"
        NSFileManager.defaultManager.createDirectoryAtPath(directory, true, null, null)
        val path = directory + file.name
        file.bytes.usePinned { pinned ->
            val data = NSData.create(bytes = pinned.addressOf(0), length = file.bytes.size.toULong())
            check(data.writeToFile(path, true)) { "Unable to prepare file" }
        }
        return NSURL.fileURLWithPath(path)
    }

    private fun cleanup(url: NSURL) {
        url.path?.let { NSFileManager.defaultManager.removeItemAtPath(it, null) }
    }

    override suspend fun save(file: SelectedFile) = suspendCancellableCoroutine<Unit> { continuation ->
        val tempUrl = temporary(file)
        val picker = UIDocumentPickerViewController(forExportingURLs = listOf(tempUrl), asCopy = true)
        val handler = object : NSObject(), UIDocumentPickerDelegateProtocol, UIAdaptivePresentationControllerDelegateProtocol {
            private var settled = false
            private fun finish() {
                if (settled) return
                settled = true
                activeDelegate = null
                cleanup(tempUrl)
                if (continuation.isActive) continuation.resume(Unit)
            }

            override fun documentPicker(controller: UIDocumentPickerViewController, didPickDocumentsAtURLs: List<*>) = finish()
            override fun documentPickerWasCancelled(controller: UIDocumentPickerViewController) = finish()
            override fun presentationControllerDidDismiss(presentationController: UIPresentationController) = finish()
        }
        activeDelegate = handler
        picker.delegate = handler
        picker.presentationController?.delegate = handler
        presenter().presentViewController(picker, true, null)
        continuation.invokeOnCancellation {
            activeDelegate = null
            cleanup(tempUrl)
        }
    }

    override suspend fun preview(file: SelectedFile) {
        val tempUrl = temporary(file)
        val controller = UIActivityViewController(activityItems = listOf(tempUrl), applicationActivities = null)
        controller.completionWithItemsHandler = { _, _, _, _ -> cleanup(tempUrl) }
        val parent = presenter()
        controller.popoverPresentationController?.let { popover ->
            popover.sourceView = parent.view
            popover.sourceRect = CGRectMake(0.0, 0.0, 1.0, 1.0)
        }
        parent.presentViewController(controller, true, null)
    }
}
