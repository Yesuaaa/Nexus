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
    "Understand the information used by EXP Digital Solutions to manage your account, deliver services, and keep work connected.",
  sections: [
    {
      id: "information",
      title: "Information you provide",
      paragraphs: [
        "EXP Digital Solutions processes the information you provide when you create an account, update your profile, submit an inquiry, or work with our team. This may include your name, email address, contact number, organization details, and account credentials.",
        "Sensitive personal information is processed only where an applicable lawful ground permits such processing and appropriate safeguards are in place.",
        "When you access EXP Digital Solutions, the platform may automatically collect technical and usage information, such as session information, browser details, authentication activity, and diagnostic logs, as applicable to the features you use. This information supports platform functionality, security, troubleshooting, and authorized operational auditing.",
      ],
    },
    {
      id: "use",
      title: "How information is used",
      paragraphs: [
        "Information is used to provide account access, respond to inquiries, coordinate services, manage projects, process related records, and communicate about your work with EXP Digital Solutions.",
        "Account activity and session information support sign-in security, access controls, troubleshooting, and operational records. Language preferences help display the interface in your selected language.",
        "Service requests and projects may also include messages, requirements, attachments, deliverables, and payment records. For workforce accounts, information may include employee details, assignments, attendance, and payroll records relevant to your work.",
        "We process personal information where permitted by applicable law, including when necessary to provide requested services, perform contractual obligations, comply with legal requirements, pursue legitimate interests that do not override individual rights, or obtain consent where required.",
      ],
    },
    {
      id: "access",
      title: "Access and service providers",
      paragraphs: [
        "Access within EXP Digital Solutions depends on account roles, permissions, and assignments. Information relevant to a request or project may be available to the people responsible for coordinating or delivering that work.",
        "The platform uses infrastructure and storage providers to operate its services. Information needed for those services may be processed through that infrastructure. Avoid including unrelated personal or confidential information in messages and attachments.",
        "When online payment is available, EXP Digital Solutions shares transaction information necessary to facilitate payment processing with Xendit, including payment amounts, currency, transaction references, and applicable customer details.",
        "Payment credentials entered through Xendit's hosted checkout are processed by Xendit. EXP Digital Solutions receives relevant transaction, payment status, and refund information for booking, invoicing, reconciliation, and financial recordkeeping purposes.",
        "Authorized users may have access to AI-assisted functionality. To provide responses, EXP Digital Solutions may transmit user instructions, relevant conversation history, tool definitions, and necessary information retrieved from authorized operational records to the configured AI service provider, which is OpenAI by default.",
        "Information transmitted to the AI provider is limited according to the intended functionality and applicable access permissions. Users must avoid submitting unnecessary personal, confidential, or restricted information. AI-assisted functionality supports authorized operational tasks and does not independently make employment, compensation, staffing, or payroll decisions. Supported changes require user confirmation before execution.",
        "Depending on the infrastructure and service providers used, personal information may be processed or stored within or outside the Philippines. Where such transfers occur, applicable data protection requirements and appropriate contractual and organizational safeguards shall be observed.",
      ],
    },
    {
      id: "storage",
      title: "Storage and account security",
      paragraphs: [
        "We determine how long to keep inquiry and project records based on the status of the request or engagement and any need to resolve a dispute. Financial and workforce records may be kept after account closure to meet applicable accounting, tax, employment, or recordkeeping obligations.",
        "Protect your sign-in details and sign out when using a shared device. No online service can guarantee complete security. If you suspect unauthorized access, contact the EXP Digital Solutions team promptly.",
        "Personal information is retained for defined periods according to its purpose, the applicable service or employment relationship, legal recordkeeping requirements, and legitimate dispute-resolution needs.",
        "When information is no longer required, it is securely deleted, anonymized, or otherwise disposed of in accordance with applicable retention procedures and legal obligations.",
        "In the event of a suspected personal data breach, we will assess the incident and take appropriate measures to contain, investigate, and mitigate its effects. Affected individuals and relevant regulatory authorities will be notified where required by applicable laws and regulations.",
      ],
    },
    {
      id: "choices",
      title: "Your information and choices",
      paragraphs: [
        "You can review and update profile details in your account settings. Use the Contact section of the EXP Digital Solutions home page to request access, correction, erasure or blocking, or a copy of your data in a portable format where applicable. You can also use that channel to object to processing or withdraw consent where consent is the basis for processing.",
        "We may need to verify your identity and check whether applicable obligations require us to keep specific records. You have the right to lodge a privacy complaint with the Philippine National Privacy Commission.",
      ],
    },
    {
      id: "updates",
      title: "Updates and questions",
      paragraphs: [
        "This page may be updated as the platform and its practices change. For questions about how your information is handled, use the contact options on the EXP Digital Solutions website or your existing service contact.",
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
    "Guidelines for using your EXP Digital Solutions account, collaborating with our team, and accessing services responsibly.",
  sections: [
    {
      id: "using-converyn",
      title: "Using EXP Digital Solutions",
      paragraphs: [
        `Version ${termsOfUseVersion}`,
        "These terms describe the use of the EXP Digital Solutions website and platform. By using EXP Digital Solutions, you agree to use its features responsibly and in accordance with these terms and the agreements that apply to your services or work.",
        "If you use EXP Digital Solutions on behalf of an organization, you should have permission to act for that organization and to share the information you submit.",
      ],
    },
    {
      id: "accounts",
      title: "Your account and access",
      paragraphs: [
        "Provide accurate account information and keep it up to date. Keep your password confidential and use only the account and access permissions assigned to you. Report suspected misuse or unauthorized access to the EXP Digital Solutions team.",
        "Available features depend on your account role, permissions, and assignments. Do not attempt to bypass those controls or access another person's account, files, or records without authorization.",
      ],
    },
    {
      id: "acceptable-use",
      title: "Responsible use",
      paragraphs: [
        "Do not use EXP Digital Solutions for unlawful, deceptive, abusive, or harmful activity. Do not upload malicious software, disrupt the platform, impersonate another person, or submit content that infringes another person's rights.",
        "Share only information and materials you are authorized to provide. Keep messages, attachments, and project activity relevant to the services or work being coordinated.",
      ],
    },
    {
      id: "services",
      title: "Requests, services, and payments",
      paragraphs: [
        "Submitting an inquiry or service request starts a discussion; it does not by itself confirm a booking, project scope, delivery date, or price. Confirmed work is governed by the quotation, agreement, or other service terms accepted for that engagement.",
        "Your service agreement sets out the payment schedule, revisions, cancellations, refunds, and delivery responsibilities for your engagement. When offered, online checkout for booking deposits or invoices is hosted by Xendit.",
        "For a billing error, refund request, or service dispute, contact your EXP Digital Solutions service representative or use the Contact section of the EXP Digital Solutions home page. Include your booking or invoice reference and describe the issue so we can find the relevant records. You retain any remedies available under applicable consumer protection law.",
      ],
    },
    {
      id: "ownership",
      title: "Content and ownership",
      paragraphs: [
        "EXP Digital Solutions branding and platform materials, and any third-party content or trademarks, remain subject to their respective owners' rights. Do not copy or redistribute protected materials without the necessary permission.",
        "You remain responsible for the materials you submit and for having the rights needed for EXP Digital Solutions to use them to deliver the requested work. Ownership and permitted use of project deliverables are governed by the relevant service agreement.",
      ],
    },
    {
      id: "availability",
      title: "Availability and account restrictions",
      paragraphs: [
        "Platform features may change or be temporarily unavailable during maintenance or service interruptions. Contact the EXP Digital Solutions team if an interruption affects an active request or project.",
        "Access may be restricted where necessary to address account security, misuse, or changes to your role or service relationship. Contact the team if you believe your access has been restricted in error.",
      ],
    },
    {
      id: "questions",
      title: "Updates and questions",
      paragraphs: [
        "Review this page for updates to platform usage terms. Questions about these terms or your service agreement can be directed to the EXP Digital Solutions team through the website's contact options or your existing service contact.",
      ],
    },
    {
      id: "privacy-data-protection",
      title: "Privacy and data protection",
      paragraphs: [
        "Personal information submitted to or collected through EXP Digital Solutions is handled in accordance with our Privacy Policy and applicable data protection laws. Users must not access, disclose, copy, or otherwise process confidential or personal information beyond their authorized responsibilities or lawful purposes. Suspected unauthorized disclosure, loss of information, or other security incidents should be reported promptly through the designated contact channels.",
      ],
    },
    {
      id: "third-party-services",
      title: "Third-party services",
      paragraphs: [
        "EXP Digital Solutions may rely on third-party services to provide certain platform functionalities, including payment processing, infrastructure, and other integrations. These services may be subject to their own applicable terms and privacy policies. Interruptions, changes, or errors affecting third-party services may affect the availability of related EXP Digital Solutions features. Nothing in this section limits responsibilities or obligations imposed on the platform operator under applicable law.",
      ],
    },
    {
      id: "Disclaimer of warranties",
      title: "Disclaimer of warranties",
      paragraphs: [
        "EXP Digital Solutions is intended to facilitate communication, service coordination, project management, and authorized business operations. While reasonable efforts are made to maintain the platform's functionality, accuracy, and availability, uninterrupted or error-free operation cannot be guaranteed. Users should report suspected errors and verify important operational information before relying on it for decisions or transactions. This provision does not exclude warranties, guarantees, or obligations that cannot lawfully be excluded.",
      ],
    },
    {
      id: "Limitation of liability",
      title: "Limitation of liability",
      paragraphs: [
        "To the extent permitted by applicable law, the platform operator shall not be liable for indirect or consequential losses arising from the misuse of EXP Digital Solutions, unauthorized sharing of account credentials, or circumstances reasonably beyond its control. Nothing in these terms excludes or limits liability for fraud, willful misconduct, or other liability that cannot lawfully be excluded or restricted.  The rights and remedies of users under applicable consumer protection and data privacy laws remain unaffected.",
      ],
    },
    {
      id: "Artificial intelligence features",
      title: "Artificial intelligence features",
      paragraphs: [
        "Certain authorized users may have access to AI-assisted features designed to support information retrieval and operational tasks. AI-generated responses and proposed actions may contain errors or incomplete information. Authorized users must review and verify proposed actions before confirming their execution. AI-assisted functionality does not replace professional judgment, required approvals, or existing authorization controls. Users must not submit confidential or restricted information except where expressly authorized for the intended purpose.",
      ],
    },
    {
      id: "Governing law and dispute resolution",
      title: "Governing law and dispute resolution",
      paragraphs: [
        "These terms are governed by the applicable laws of the Republic of the Philippines. Users are encouraged to contact the platform operator through the designated support channels to resolve concerns or disputes. Nothing in these terms prevents users from seeking remedies before the appropriate courts or regulatory authorities in accordance with applicable law.",
      ],
    },
  ],
}
