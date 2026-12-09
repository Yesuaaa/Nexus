package com.nexus.app.features.services.components

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material.icons.outlined.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp
import com.nexus.app.features.services.model.ServiceDto

/** Preserve the existing catalog icon mapping used by booking selections. */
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

/**
 * Matches the web service-icon.tsx category mapping and 1.8px Lucide outlines.
 * Paths adapted from lucide-react 1.61.0; license bundled in composeResources/files/licenses.
 */
object ServiceIcons {
    /** Seeded service names need a more specific icon than their broad category key. */
    fun forService(name: String, key: String): ImageVector = when (name.trim().lowercase()) {
        "business development" -> Partnership
        "corporate events management" -> Events
        "customer service" -> Support
        "digital printing" -> Printing
        "ecommerce management" -> Commerce
        "email marketing" -> Email
        "product photography" -> Photography
        else -> forKey(key)
    }

    fun forKey(key: String): ImageVector = when (key.trim().lowercase()) {
        "social" -> Social
        "advertising" -> Advertising
        "business" -> Business
        "video" -> Video
        "code" -> Code
        "search" -> Search
        "email" -> Email
        "design" -> Design
        else -> General
    }

    private val Partnership = icon(
        name = "handshake",
        outlines = listOf(
            "m11 17 2 2a1 1 0 1 0 3-3",
            "m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4",
            "m21 3 1 11h-2",
            "M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3",
            "M3 4h8",
        ),
    )

    private val Events = icon(
        name = "calendar-days",
        outlines = listOf(
            "M8 2v3",
            "M16 2v3",
            "M5 3H19A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3Z",
            "M3 9h18",
            "M8 13h.01",
            "M12 13h.01",
            "M16 13h.01",
            "M8 17h.01",
            "M12 17h.01",
            "M16 17h.01",
        ),
    )

    private val Support = icon(
        name = "headset",
        outlines = listOf(
            "M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z",
            "M21 16v2a4 4 0 0 1-4 4h-5",
        ),
    )

    private val Printing = icon(
        name = "printer",
        outlines = listOf(
            "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2",
            "M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6",
            "M7 14H17A1 1 0 0 1 18 15V21A1 1 0 0 1 17 22H7A1 1 0 0 1 6 21V15A1 1 0 0 1 7 14Z",
        ),
    )

    private val Commerce = icon(
        name = "shopping-cart",
        outlines = listOf(
            "m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18",
            "M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25",
            "M20 20A2 2 0 1 0 16 20A2 2 0 1 0 20 20Z",
            "M10 20A2 2 0 1 0 6 20A2 2 0 1 0 10 20Z",
        ),
    )

    private val Photography = icon(
        name = "camera",
        outlines = listOf(
            "M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z",
            "M15 13A3 3 0 1 0 9 13A3 3 0 1 0 15 13Z",
        ),
    )

    private val Social = icon(
        name = "share-2",
        outlines = listOf(
            "M21 5A3 3 0 1 0 15 5A3 3 0 1 0 21 5Z",
            "M9 12A3 3 0 1 0 3 12A3 3 0 1 0 9 12Z",
            "M21 19A3 3 0 1 0 15 19A3 3 0 1 0 21 19Z",
            "M8.59 13.51L15.42 17.49",
            "M15.41 6.51L8.59 10.49",
        ),
    )

    private val Advertising = icon(
        name = "badge-dollar-sign",
        outlines = listOf(
            "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z",
            "M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8",
            "M12 18V6",
        ),
    )

    private val Business = icon(
        name = "briefcase-business",
        outlines = listOf(
            "M12 12h.01",
            "M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2",
            "M22 13a18.15 18.15 0 0 1-20 0",
            "M4 6H20A2 2 0 0 1 22 8V18A2 2 0 0 1 20 20H4A2 2 0 0 1 2 18V8A2 2 0 0 1 4 6Z",
        ),
    )

    private val Video = icon(
        name = "clapperboard",
        outlines = listOf(
            "m12.296 3.464 3.02 3.956",
            "M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z",
            "M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
            "m6.18 5.276 3.1 3.899",
        ),
    )

    private val Code = icon(
        name = "code-xml",
        outlines = listOf(
            "m18 16 4-4-4-4",
            "m6 8-4 4 4 4",
            "m14.5 4-5 16",
        ),
    )

    private val Search = icon(
        name = "search",
        outlines = listOf(
            "m21 21-4.34-4.34",
            "M19 11A8 8 0 1 0 3 11A8 8 0 1 0 19 11Z",
        ),
    )

    private val Email = icon(
        name = "mail",
        outlines = listOf(
            "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7",
            "M4 4H20A2 2 0 0 1 22 6V18A2 2 0 0 1 20 20H4A2 2 0 0 1 2 18V6A2 2 0 0 1 4 4Z",
        ),
    )

    private val Design = icon(
        name = "palette",
        outlines = listOf(
            "M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z",
        ),
        filled = "M14 6.5A0.5 0.5 0 1 0 13 6.5A0.5 0.5 0 1 0 14 6.5Z M18 10.5A0.5 0.5 0 1 0 17 10.5A0.5 0.5 0 1 0 18 10.5Z M7 12.5A0.5 0.5 0 1 0 6 12.5A0.5 0.5 0 1 0 7 12.5Z M9 7.5A0.5 0.5 0 1 0 8 7.5A0.5 0.5 0 1 0 9 7.5Z",
    )

    private val General = icon(
        name = "sparkles",
        outlines = listOf(
            "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z",
            "M20 2v4",
            "M22 4h-4",
            "M6 20A2 2 0 1 0 2 20A2 2 0 1 0 6 20Z",
        ),
    )

    private fun icon(name: String, outlines: List<String>, filled: String? = null): ImageVector {
        val builder = ImageVector.Builder(
            name = name, defaultWidth = 24.dp, defaultHeight = 24.dp,
            viewportWidth = 24f, viewportHeight = 24f,
        )
        // Keep SVG paths separate: each relative move starts from its own origin.
        outlines.forEach { outline ->
            builder.addPath(
                pathData = addPathNodes(outline), fill = null, stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
            )
        }
        filled?.let {
            builder.addPath(
                pathData = addPathNodes(it), fill = SolidColor(Color.Black), stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
            )
        }
        return builder.build()
    }
}
