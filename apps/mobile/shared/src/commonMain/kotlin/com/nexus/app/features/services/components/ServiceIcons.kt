package com.nexus.app.features.services.components

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material.icons.outlined.*
import androidx.compose.ui.graphics.vector.ImageVector
import com.nexus.app.features.services.model.ServiceDto

/** Specific service identities take precedence over the API's broad category keys. */
fun serviceIcon(service: ServiceDto): ImageVector {
    val name = service.name.lowercase().trim()
    return when {
        "community" in name -> Icons.Outlined.Groups
        "social" in name -> Icons.Outlined.Share
        "advertis" in name || "paid ads" in name -> Icons.Outlined.Campaign
        "customer" in name || "support" in name -> Icons.Outlined.SupportAgent
        "video production" in name || "film" in name -> Icons.Outlined.Movie
        "video" in name -> Icons.Outlined.VideoLibrary
        "website" in name || "web design" in name || "development" in name && "business" !in name -> Icons.Outlined.Code
        "seo" in name || "search engine" in name -> Icons.Outlined.Search
        "email" in name || "newsletter" in name -> Icons.Outlined.MailOutline
        "graphic" in name || "design" in name -> Icons.Outlined.Palette
        "ecommerce" in name || "e-commerce" in name -> Icons.Outlined.ShoppingCart
        "business" in name -> Icons.AutoMirrored.Outlined.TrendingUp
        "photograph" in name -> Icons.Outlined.PhotoCamera
        "print" in name -> Icons.Outlined.Print
        "event" in name -> Icons.Outlined.EventAvailable
        else -> when (service.iconKey.lowercase()) {
            "social" -> Icons.Outlined.Share
            "advertising" -> Icons.Outlined.Campaign
            "business" -> Icons.Outlined.WorkOutline
            "video" -> Icons.Outlined.Videocam
            "code" -> Icons.Outlined.Code
            "search" -> Icons.Outlined.Search
            "email" -> Icons.Outlined.MailOutline
            "design" -> Icons.Outlined.Palette
            else -> Icons.Outlined.AutoAwesome
        }
    }
}
