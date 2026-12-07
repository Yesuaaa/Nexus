export type LegalSection = {
  id: string
  title: string
  paragraphs: readonly string[]
}

export type LegalDocument = {
  title: string
  summary: string
  sections: readonly LegalSection[]
}

// Before publication, confirm the controller's legal name, privacy contact,
// retention schedule, and which providers handle production data.
export const privacyPolicy: LegalDocument = {
  title: "Privacy Policy",
  summary:
    "Understand the information used by Converyn to manage your account, deliver services, and keep work connected.",
  sections: [
    {
      id: "information",
      title: "Information you provide",
      paragraphs: [
        "Converyn processes the information you provide when you create an account, update your profile, submit an inquiry, or work with our team. This may include your name, email address, contact number, organization details, and account credentials.",
        "Service requests and projects may also include messages, requirements, attachments, deliverables, and payment records. For workforce accounts, information may include employee details, assignments, attendance, and payroll records relevant to your work.",
      ],
    },
    {
      id: "use",
      title: "How information is used",
      paragraphs: [
        "Information is used to provide account access, respond to inquiries, coordinate services, manage projects, process related records, and communicate about your work with Converyn.",
        "Account activity and session information support sign-in security, access controls, troubleshooting, and operational records. Language preferences help display the interface in your selected language.",
      ],
    },
    {
      id: "access",
      title: "Access and service providers",
      paragraphs: [
        "Access within Converyn depends on account roles, permissions, and assignments. Information relevant to a request or project may be available to the people responsible for coordinating or delivering that work.",
        "The platform uses infrastructure and storage providers to operate its services. Information needed for those services may be processed through that infrastructure. Avoid including unrelated personal or confidential information in messages and attachments.",
        "When Xendit checkout is available, we send Xendit the payment amount, currency, and a transaction reference. You enter your card details on Xendit's checkout page. We receive payment and refund information to update the booking or invoice and keep a financial record.",
        "If you use the AI assistant where it is enabled, we send your messages and relevant conversation context to the configured AI provider. Depending on your request and access permissions, that context can include information retrieved from Converyn records. OpenAI is the default provider. Share personal information with the assistant only when it is needed for your request.",
      ],
    },
    {
      id: "storage",
      title: "Storage and account security",
      paragraphs: [
        "We determine how long to keep inquiry and project records based on the status of the request or engagement and any need to resolve a dispute. Financial and workforce records may be kept after account closure to meet applicable accounting, tax, employment, or recordkeeping obligations.",
        "Protect your sign-in details and sign out when using a shared device. No online service can guarantee complete security. If you suspect unauthorized access, contact the Converyn team promptly.",
      ],
    },
    {
      id: "choices",
      title: "Your information and choices",
      paragraphs: [
        "You can review and update profile details in your account settings. Use the Contact section of the Converyn home page to request access, correction, erasure or blocking, or a copy of your data in a portable format where applicable. You can also use that channel to object to processing or withdraw consent where consent is the basis for processing.",
        "We may need to verify your identity and check whether applicable obligations require us to keep specific records. You have the right to lodge a privacy complaint with the Philippine National Privacy Commission.",
      ],
    },
    {
      id: "updates",
      title: "Updates and questions",
      paragraphs: [
        "This page may be updated as the platform and its practices change. For questions about how your information is handled, use the contact options on the Converyn website or your existing service contact.",
      ],
    },
  ],
}

// Before publication, confirm the effective date and the monitored channel for
// billing complaints, refund requests, and service disputes.
// Update with the accepted revision in the API inquiry schema.
export const termsOfUseVersion = "1"

export const termsOfUse: LegalDocument = {
  title: "Terms of Use",
  summary:
    "Guidelines for using your Converyn account, collaborating with our team, and accessing services responsibly.",
  sections: [
    {
      id: "using-converyn",
      title: "Using Converyn",
      paragraphs: [
        `Version ${termsOfUseVersion}`,
        "These terms describe the use of the Converyn website and platform. By using Converyn, you agree to use its features responsibly and in accordance with these terms and the agreements that apply to your services or work.",
        "If you use Converyn on behalf of an organization, you should have permission to act for that organization and to share the information you submit.",
      ],
    },
    {
      id: "accounts",
      title: "Your account and access",
      paragraphs: [
        "Provide accurate account information and keep it up to date. Keep your password confidential and use only the account and access permissions assigned to you. Report suspected misuse or unauthorized access to the Converyn team.",
        "Available features depend on your account role, permissions, and assignments. Do not attempt to bypass those controls or access another person's account, files, or records without authorization.",
      ],
    },
    {
      id: "acceptable-use",
      title: "Responsible use",
      paragraphs: [
        "Do not use Converyn for unlawful, deceptive, abusive, or harmful activity. Do not upload malicious software, disrupt the platform, impersonate another person, or submit content that infringes another person's rights.",
        "Share only information and materials you are authorized to provide. Keep messages, attachments, and project activity relevant to the services or work being coordinated.",
      ],
    },
    {
      id: "services",
      title: "Requests, services, and payments",
      paragraphs: [
        "Submitting an inquiry or service request starts a discussion; it does not by itself confirm a booking, project scope, delivery date, or price. Confirmed work is governed by the quotation, agreement, or other service terms accepted for that engagement.",
        "Your service agreement sets out the payment schedule, revisions, cancellations, refunds, and delivery responsibilities for your engagement. When offered, online checkout for booking deposits or invoices is hosted by Xendit.",
        "For a billing error, refund request, or service dispute, contact your Converyn service representative or use the Contact section of the Converyn home page. Include your booking or invoice reference and describe the issue so we can find the relevant records. You retain any remedies available under applicable consumer protection law.",
      ],
    },
    {
      id: "ownership",
      title: "Content and ownership",
      paragraphs: [
        "Converyn branding and platform materials, and any third-party content or trademarks, remain subject to their respective owners' rights. Do not copy or redistribute protected materials without the necessary permission.",
        "You remain responsible for the materials you submit and for having the rights needed for Converyn to use them to deliver the requested work. Ownership and permitted use of project deliverables are governed by the relevant service agreement.",
      ],
    },
    {
      id: "availability",
      title: "Availability and account restrictions",
      paragraphs: [
        "Platform features may change or be temporarily unavailable during maintenance or service interruptions. Contact the Converyn team if an interruption affects an active request or project.",
        "Access may be restricted where necessary to address account security, misuse, or changes to your role or service relationship. Contact the team if you believe your access has been restricted in error.",
      ],
    },
    {
      id: "questions",
      title: "Updates and questions",
      paragraphs: [
        "Review this page for updates to platform usage terms. Questions about these terms or your service agreement can be directed to the Converyn team through the website's contact options or your existing service contact.",
      ],
    },
  ],
}
