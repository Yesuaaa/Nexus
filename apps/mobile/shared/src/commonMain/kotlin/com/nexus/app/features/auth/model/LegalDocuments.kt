package com.nexus.app.features.auth.model

enum class LegalDocumentKind { PRIVACY_POLICY, TERMS_OF_USE }

internal data class LegalSection(val title: String, val paragraphs: List<String>)
internal data class LegalDocument(val title: String, val summary: String, val sections: List<LegalSection>)

internal fun legalDocument(kind: LegalDocumentKind): LegalDocument = when (kind) {
    LegalDocumentKind.PRIVACY_POLICY -> privacyPolicy
    LegalDocumentKind.TERMS_OF_USE -> termsOfUse
}

// Keep this presentation copy aligned with the web legal documents.
private val privacyPolicy = LegalDocument(
    title = "Privacy Policy",
    summary = "Understand the information used by Converyn to manage your account, deliver services, and keep work connected.",
    sections = listOf(
        LegalSection(
            title = "Information you provide",
            paragraphs = listOf(
                "Converyn processes the information you provide when you create an account, update your profile, submit an inquiry, or work with our team. This may include your name, email address, contact number, organization details, and account credentials.",
                "Service requests and projects may also include messages, requirements, attachments, deliverables, and payment records. For workforce accounts, information may include employee details, assignments, attendance, and payroll records relevant to your work.",
            ),
        ),
        LegalSection(
            title = "How information is used",
            paragraphs = listOf(
                "Information is used to provide account access, respond to inquiries, coordinate services, manage projects, process related records, and communicate about your work with Converyn.",
                "Account activity and session information support sign-in security, access controls, troubleshooting, and operational records. Language preferences help display the interface in your selected language.",
            ),
        ),
        LegalSection(
            title = "Access and service providers",
            paragraphs = listOf(
                "Access within Converyn depends on account roles, permissions, and assignments. Information relevant to a request or project may be available to the people responsible for coordinating or delivering that work.",
                "The platform uses infrastructure and storage providers to operate its services. Information needed for those services may be processed through that infrastructure. Avoid including unrelated personal or confidential information in messages and attachments.",
            ),
        ),
        LegalSection(
            title = "Storage and account security",
            paragraphs = listOf(
                "Converyn stores account and work records to support its services and operational history. Retention depends on the type of record, the service relationship, and applicable obligations; closing an account does not necessarily remove associated project or financial records.",
                "Protect your sign-in details and sign out when using a shared device. No online service can guarantee complete security. If you suspect unauthorized access, contact the Converyn team promptly.",
            ),
        ),
        LegalSection(
            title = "Your information and choices",
            paragraphs = listOf(
                "You can review and update the profile details available in your account settings. Contact the Converyn team to ask about access to, correction of, or deletion of other personal information, or to raise a privacy concern.",
                "Requests may require identity verification and review of records that need to be retained. The available response depends on the information involved and applicable requirements.",
            ),
        ),
        LegalSection(
            title = "Updates and questions",
            paragraphs = listOf(
                "This page may be updated as the platform and its practices change. For questions about how your information is handled, use the contact options on the Converyn website or your existing service contact.",
            ),
        ),
    ),
)

private val termsOfUse = LegalDocument(
    title = "Terms of Use",
    summary = "Guidelines for using your Converyn account, collaborating with our team, and accessing services responsibly.",
    sections = listOf(
        LegalSection(
            title = "Using Converyn",
            paragraphs = listOf(
                "These terms describe the use of the Converyn website and platform. By using Converyn, you agree to use its features responsibly and in accordance with these terms and the agreements that apply to your services or work.",
                "If you use Converyn on behalf of an organization, you should have permission to act for that organization and to share the information you submit.",
            ),
        ),
        LegalSection(
            title = "Your account and access",
            paragraphs = listOf(
                "Provide accurate account information and keep it up to date. Keep your password confidential and use only the account and access permissions assigned to you. Report suspected misuse or unauthorized access to the Converyn team.",
                "Available features depend on your account role, permissions, and assignments. Do not attempt to bypass those controls or access another person's account, files, or records without authorization.",
            ),
        ),
        LegalSection(
            title = "Responsible use",
            paragraphs = listOf(
                "Do not use Converyn for unlawful, deceptive, abusive, or harmful activity. Do not upload malicious software, disrupt the platform, impersonate another person, or submit content that infringes another person's rights.",
                "Share only information and materials you are authorized to provide. Keep messages, attachments, and project activity relevant to the services or work being coordinated.",
            ),
        ),
        LegalSection(
            title = "Requests, services, and payments",
            paragraphs = listOf(
                "Submitting an inquiry or service request starts a discussion; it does not by itself confirm a booking, project scope, delivery date, or price. Confirmed work is governed by the quotation, agreement, or other service terms accepted for that engagement.",
                "Payment schedules, revisions, cancellations, refunds, and delivery responsibilities should be reviewed in the agreement for your specific service. Contact your Converyn service representative if those details need clarification.",
            ),
        ),
        LegalSection(
            title = "Content and ownership",
            paragraphs = listOf(
                "Converyn branding and platform materials, and any third-party content or trademarks, remain subject to their respective owners' rights. Do not copy or redistribute protected materials without the necessary permission.",
                "You remain responsible for the materials you submit and for having the rights needed for Converyn to use them to deliver the requested work. Ownership and permitted use of project deliverables are governed by the relevant service agreement.",
            ),
        ),
        LegalSection(
            title = "Availability and account restrictions",
            paragraphs = listOf(
                "Platform features may change or be temporarily unavailable during maintenance or service interruptions. Contact the Converyn team if an interruption affects an active request or project.",
                "Access may be restricted where necessary to address account security, misuse, or changes to your role or service relationship. Contact the team if you believe your access has been restricted in error.",
            ),
        ),
        LegalSection(
            title = "Updates and questions",
            paragraphs = listOf(
                "Review this page for updates to platform usage terms. Questions about these terms or your service agreement can be directed to the Converyn team through the website's contact options or your existing service contact.",
            ),
        ),
    ),
)

