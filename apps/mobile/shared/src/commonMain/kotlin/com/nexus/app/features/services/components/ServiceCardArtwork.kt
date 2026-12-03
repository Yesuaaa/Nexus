package com.nexus.app.features.services.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import coil3.compose.SubcomposeAsyncImage
import com.nexus.app.core.network.ApiEndpoints
import com.nexus.app.features.services.model.ServiceDto
import nexusmobile.shared.generated.resources.*
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** Bundled artwork remains visible while an API photo loads, or if it fails. */
@Composable
fun ServiceCardArtwork(
    service: ServiceDto,
    modifier: Modifier = Modifier,
    darkened: Boolean = true,
    contentDescription: String? = null,
) {
    Box(modifier.then(if (contentDescription == null) Modifier else Modifier.semantics { this.contentDescription = contentDescription })) {
        Image(painterResource(serviceArtwork(service)), null, Modifier.matchParentSize(), contentScale = ContentScale.Crop)
        service.imageUrl?.takeIf { it.isNotBlank() }?.let { url ->
            SubcomposeAsyncImage(
                model = if (url.startsWith("/")) ApiEndpoints.DEFAULT_BASE_URL + url else url,
                contentDescription = null, modifier = Modifier.matchParentSize(), contentScale = ContentScale.Crop,
                loading = {}, error = {},
            )
        }
        // The stronger bottom scrim protects titles and the request action on bright photos.
        if (darkened) Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(
            Color(0xFF08162E).copy(alpha = .35f),
            Color(0xFF08162E).copy(alpha = .50f),
            Color(0xFF08162E).copy(alpha = .86f),
        ))))
    }
}

private fun serviceArtwork(service: ServiceDto): DrawableResource {
    val name = service.name.lowercase()
    return when {
        "community" in name -> Res.drawable.service_community
        "social" in name -> Res.drawable.service_social
        "advertis" in name || "paid ads" in name -> Res.drawable.service_advertising
        "customer" in name || "support" in name -> Res.drawable.service_support
        "video production" in name || "film" in name -> Res.drawable.service_video_production
        "video" in name -> Res.drawable.service_video_marketing
        "website" in name || "web design" in name -> Res.drawable.service_website
        "seo" in name || "search engine" in name -> Res.drawable.service_search
        "email" in name || "newsletter" in name -> Res.drawable.service_email
        "graphic" in name || "design" in name -> Res.drawable.service_design
        "ecommerce" in name || "e-commerce" in name -> Res.drawable.service_ecommerce
        "business" in name -> Res.drawable.service_business
        "photograph" in name -> Res.drawable.service_photography
        "print" in name -> Res.drawable.service_printing
        "event" in name -> Res.drawable.service_events
        else -> when (service.iconKey.lowercase()) {
            "social" -> Res.drawable.service_social
            "advertising" -> Res.drawable.service_advertising
            "business" -> Res.drawable.service_business
            "video" -> Res.drawable.service_video_production
            "search" -> Res.drawable.service_search
            "email" -> Res.drawable.service_email
            "design" -> Res.drawable.service_design
            else -> Res.drawable.service_website
        }
    }
}
