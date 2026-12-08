@file:OptIn(kotlinx.cinterop.ExperimentalForeignApi::class)
package com.nexus.app.core.files

import kotlinx.cinterop.*
import kotlinx.coroutines.*
import platform.Foundation.*
import platform.UIKit.*
import platform.PhotosUI.*
import platform.UniformTypeIdentifiers.*
import platform.darwin.NSObject
import platform.darwin.dispatch_async
import platform.darwin.dispatch_get_main_queue
import platform.posix.memcpy
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Imported documents are copied into the app sandbox; no broad filesystem permission is requested. */
class IosFiles : PlatformFiles {
    private var delegate: UIDocumentPickerDelegateProtocol? = null
    private var photoDelegate: PHPickerViewControllerDelegateProtocol? = null
    private fun presenter(): UIViewController {
        val scene = UIApplication.sharedApplication.connectedScenes.filterIsInstance<UIWindowScene>()
            .firstOrNull { it.activationState == UISceneActivationStateForegroundActive } ?: error("No active window")
        var controller = scene.windows.filterIsInstance<UIWindow>().firstOrNull { it.isKeyWindow }
            ?.rootViewController ?: error("No active window")
        while (controller.presentedViewController != null) controller = controller.presentedViewController!!
        return controller
    }
    override suspend fun select(): SelectedFile? = selectFile(listOf("com.adobe.pdf", "public.png", "public.jpeg", "public.plain-text", "com.microsoft.word.doc", "org.openxmlformats.wordprocessingml.document"), true)
    override suspend fun selectImage(): SelectedFile? = withContext(Dispatchers.Main.immediate) {
        check(delegate == null && photoDelegate == null) { "Finish the current file selection first." }
        suspendCancellableCoroutine { continuation ->
            val configuration = PHPickerConfiguration().apply { filter = PHPickerFilter.imagesFilter; selectionLimit = 1 }
            val picker = PHPickerViewController(configuration)
            val handler = object : NSObject(), PHPickerViewControllerDelegateProtocol {
                override fun picker(picker: PHPickerViewController, didFinishPicking: List<*>) {
                    picker.dismissViewControllerAnimated(true, null)
                    val result = didFinishPicking.firstOrNull() as? PHPickerResult
                    if (result == null) {
                        photoDelegate = null
                        if (continuation.isActive) continuation.resume(null)
                        return
                    }
                    result.itemProvider.loadFileRepresentationForTypeIdentifier("public.image") { url, providerError ->
                        val outcome = runCatching {
                            check(providerError == null && url != null) { "Unable to load selected photo. Please retry." }
                            val size = (NSFileManager.defaultManager.attributesOfItemAtPath(url.path!!, null)?.get(NSFileSize) as? NSNumber)?.longLongValue ?: 0
                            require(size in 1..20L * 1024 * 1024) { "Choose a photo up to 20 MB." }
                            val data = NSData.dataWithContentsOfURL(url) ?: error("Unable to read photo")
                            val image = UIImage.imageWithData(data) ?: error("Unsupported image")
                            // Normalize HEIC and other photo formats into an accepted profile upload.
                            val encoded = listOf(0.85, 0.65, 0.45, 0.25).firstNotNullOfOrNull { quality ->
                                UIImageJPEGRepresentation(image, quality)?.takeIf { it.length in 1uL..(2uL * 1024uL * 1024uL) }
                            } ?: error("Choose a smaller image (up to 2 MB after conversion).")
                            val bytes = ByteArray(encoded.length.toInt())
                            bytes.usePinned { memcpy(it.addressOf(0), encoded.bytes, encoded.length) }
                            SelectedFile("photo-${NSUUID().UUIDString}.jpg", "image/jpeg", bytes)
                        }
                        dispatch_async(dispatch_get_main_queue()) {
                            if (photoDelegate === this) photoDelegate = null
                            if (continuation.isActive) outcome.fold({ continuation.resume(it) }, { continuation.resumeWithException(it) })
                        }
                    }
                }
            }
            photoDelegate = handler
            picker.delegate = handler
            try { presenter().presentViewController(picker, true, null) }
            catch (error: Exception) { photoDelegate = null; continuation.resumeWithException(error) }
            continuation.invokeOnCancellation {
                dispatch_async(dispatch_get_main_queue()) {
                    if (photoDelegate === handler) { photoDelegate = null; picker.dismissViewControllerAnimated(true, null) }
                }
            }
        }
    }
    private suspend fun selectFile(types: List<String>, document: Boolean): SelectedFile? = withContext(Dispatchers.Main.immediate) { suspendCancellableCoroutine { continuation ->
        check(delegate == null && photoDelegate == null) { "Finish the current file selection first." }
        val picker = UIDocumentPickerViewController(forOpeningContentTypes = types.mapNotNull { UTType.typeWithIdentifier(it) }, asCopy = true)
        val handler = object : NSObject(), UIDocumentPickerDelegateProtocol {
            override fun documentPicker(controller: UIDocumentPickerViewController, didPickDocumentsAtURLs: List<*>) {
                try {
                    val url = didPickDocumentsAtURLs.firstOrNull() as? NSURL ?: error("No file selected")
                    val attributes = NSFileManager.defaultManager.attributesOfItemAtPath(url.path!!, null)
                    val size = (attributes?.get(NSFileSize) as? NSNumber)?.longLongValue ?: 0
                    require(size in 1..5L * 1024 * 1024) { "Select a file between 1 byte and 5 MB." }
                    val data = NSData.dataWithContentsOfURL(url) ?: error("Unable to read selected file")
                    val name = url.lastPathComponent ?: "attachment"
                    val extension = name.substringAfterLast('.', "").lowercase()
                    val mime = (supportedFileTypes + ("image/webp" to listOf("webp"))).entries.firstOrNull { extension in it.value }?.key ?: error("Unsupported file type")
                    val bytes = ByteArray(data.length.toInt())
                    bytes.usePinned { memcpy(it.addressOf(0), data.bytes, data.length) }
                    val file = SelectedFile(name, mime, bytes).also { if (document) validateFile(it) }
                    if (continuation.isActive) continuation.resume(file)
                } catch (error: Exception) { if (continuation.isActive) continuation.resumeWithException(error) }
                if (delegate === this) delegate = null
            }
            override fun documentPickerWasCancelled(controller: UIDocumentPickerViewController) {
                if (continuation.isActive) continuation.resume(null)
                if (delegate === this) delegate = null
            }
        }
        delegate = handler
        picker.delegate = handler
        picker.allowsMultipleSelection = false
        try { presenter().presentViewController(picker, true, null) }
        catch (error: Exception) { delegate = null; continuation.resumeWithException(error) }
        continuation.invokeOnCancellation { dispatch_async(dispatch_get_main_queue()) {
            if (delegate === handler) { delegate = null; picker.dismissViewControllerAnimated(true, null) }
        } }
    } }
    private fun temporary(file: SelectedFile): NSURL {
        validateFile(file)
        val directory = NSTemporaryDirectory() + "workflow-previews/${NSUUID().UUIDString}/"
        NSFileManager.defaultManager.createDirectoryAtPath(directory, true, null, null)
        val path = directory + file.name
        file.bytes.usePinned { pinned ->
            val data = NSData.create(bytes = pinned.addressOf(0), length = file.bytes.size.toULong())
            check(data.writeToFile(path, true)) { "Unable to prepare file" }
        }
        return NSURL.fileURLWithPath(path)
    }
    private fun cleanup(url: NSURL) { url.URLByDeletingLastPathComponent?.path?.let { NSFileManager.defaultManager.removeItemAtPath(it, null) } }
    override suspend fun save(file: SelectedFile) = withContext(Dispatchers.Main.immediate) {
        check(delegate == null && photoDelegate == null) { "Finish the current file selection first." }
        val url = temporary(file)
        try {
            suspendCancellableCoroutine<Unit> { continuation ->
                val picker = UIDocumentPickerViewController(forExportingURLs = listOf(url), asCopy = true)
                val handler = object : NSObject(), UIDocumentPickerDelegateProtocol {
                    override fun documentPicker(controller: UIDocumentPickerViewController, didPickDocumentsAtURLs: List<*>) {
                        if (delegate === this) delegate = null
                        if (continuation.isActive) continuation.resume(Unit)
                    }
                    override fun documentPickerWasCancelled(controller: UIDocumentPickerViewController) {
                        if (delegate === this) delegate = null
                        if (continuation.isActive) continuation.cancel(CancellationException("File export cancelled"))
                    }
                }
                delegate = handler
                picker.delegate = handler
                try { presenter().presentViewController(picker, true, null) }
                catch (error: Exception) { delegate = null; continuation.resumeWithException(error) }
                continuation.invokeOnCancellation { dispatch_async(dispatch_get_main_queue()) {
                    if (delegate === handler) { delegate = null; picker.dismissViewControllerAnimated(true, null) }
                } }
            }
        } finally { cleanup(url) }
    }
    override suspend fun preview(file: SelectedFile) = withContext(Dispatchers.Main.immediate) {
        val url = temporary(file)
        val controller = UIActivityViewController(activityItems = listOf(url), applicationActivities = null)
        controller.completionWithItemsHandler = { _, _, _, _ -> cleanup(url) }
        val parent = presenter()
        controller.popoverPresentationController?.sourceView = parent.view
        try { parent.presentViewController(controller, true, null) }
        catch (error: Exception) { cleanup(url); throw error }
    }
}
