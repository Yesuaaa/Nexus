import type { AuthLanguage } from "../model/types"
const languageStorageKey = "exp-auth-language"

export function getStoredAuthLanguage(): AuthLanguage {
  try {
    return window.localStorage.getItem(languageStorageKey) === "fil"
      ? "fil"
      : "en"
  } catch {
    return "en"
  }
}

export function storeAuthLanguage(language: AuthLanguage) {
  try {
    window.localStorage.setItem(languageStorageKey, language)
  } catch {
    // The current page still uses the selected language when storage is blocked.
  }
}

const copy = {
  en: {
    language: "Language",
    accountNavigation: "Account",
    community: "Converyn community",
    firstNamePlaceholder: "John",
    lastNamePlaceholder: "Doe",
    createAccountLink: "Register",
    signInLink: "Sign In",
    noAccountYet: "Don't have an account?",
    haveAccountYet: "Already have an account?",
    createOne: "Create one",
    signInHere: "Sign in",
    clientEyebrow: "Client portal",
    loginTitle: "Welcome back",
    workforceLoginEyebrow: "Converyn Workforce Portal",
    workforceLoginTitle: "Staff sign in",
    registerLead: "Start a project.",
    registerTitle: "Create account.",
    loginSubtitle:
      "Sign in to manage your service requests, active projects, and live team threads.",
    workforceLoginSubtitle:
      "Enter your Converyn workforce credentials to manage inquiries, build quotations, and oversee active client threads.",
    workforceAccessHelp: "Need workforce access? Contact your Department Head.",
    registerSubtitle:
      "We'll email you a verification code. Enter it to create your Converyn account.",
    firstName: "First name",
    lastName: "Last name",
    contactNumber: "Contact number",
    emailAddress: "Email address",
    password: "Password",
    confirmPassword: "Confirm Password",
    forgotPassword: "Forgot password?",
    recoveryTitle: "Reset your password",
    recoveryClientBody:
      "Password resets by email aren't available yet. Email our support team from the address on your account and we'll help you sign in again.",
    recoveryWorkforceBody:
      "Team accounts are managed by your organization. Ask a Superadmin to reset your password in Account Management, then sign in with the new password they give you.",
    recoveryEmailSupport: "Email support",
    recoveryInstructions:
      "Enter the email address on your account to request a reset link.",
    sendResetLink: "Send reset link",
    resetLinkSent:
      "If the account is eligible for email recovery, a reset link will arrive by email. Check your spam folder if you don't see it.",
    recoveryClientHelp:
      "Contact support if you still can't access your account.",
    recoveryWorkforceHelp:
      "Ask a Superadmin for help if you still can't access your account.",
    resetPasswordButton: "Save new password",
    newPassword: "New password",
    resetComplete:
      "Your password has been changed. You can now sign in with your new password.",
    resetLinkInvalid: "This reset link is invalid or expired.",
    requestNewLink: "Request a new link",
    emailActionPending: "Please wait…",
    emailActionRateLimited: "Too many requests. Wait a minute and try again.",
    verifyEmail: "Verify your email",
    verificationInstructions: "Enter the eight-digit code we sent to",
    verificationExpiry: "The code expires in 15 minutes.",
    verificationCode: "Verification code",
    verificationCodeRequired: "Enter the eight-digit verification code.",
    verificationCodeInvalid:
      "This code is invalid or expired. Check the code or send a new one.",
    resendCode: "Send a new code",
    changeEmail: "Change email address",
    backToSignIn: "Back to sign in",
    showPassword: "Show",
    hidePassword: "Hide",
    passwordHint: "Use at least 12 characters.",
    signingIn: "Signing In…",
    creatingAccount: "Creating Account…",
    signInButton: "Sign In",
    createAccountButton: "Create Account",
    workforcePortalPrompt: "Converyn team member?",
    workforcePortalLink: "Open the team portal",
    clientPortalPrompt: "Looking for client services?",
    clientPortalLink: "Client sign in",
    workforceAccountRequired:
      "Use an Admin, Staff, or Superadmin account to access the team portal.",
    clientAccountRequired:
      "This sign-in is for client accounts. Converyn team members should use the team portal.",
    about: "About",
    terms: "Terms of Use",
    privacy: "Privacy Policy",
    cookies: "Cookie Policy",
    copyright: "Copyright Policy",
    firstNameRequired: "Enter your first name.",
    lastNameRequired: "Enter your last name.",
    nameCombinedLength:
      "First and last name together must be 100 characters or fewer.",
    nameInvalid:
      "Use letters, spaces, periods, apostrophes or hyphens, starting with a letter.",
    contactRequired: "Enter your contact number.",
    contactInvalid: "Enter 11 digits starting with 09 or 08.",
    emailRequired: "Enter your email address.",
    emailInvalid: "Enter a valid email address, such as name@example.com.",
    passwordRequired: "Enter your password.",
    passwordShort: "Use at least 12 characters for your password.",
    passwordLong: "Password is too long. Use fewer characters.",
    passwordCapital: "Include at least one capital letter.",
    passwordLowercase: "Include at least one lowercase letter.",
    passwordNumber: "Include at least one number.",
    passwordSpecial: "Include at least one special character.",
    confirmRequired: "Confirm your password.",
    passwordMismatch: "Passwords do not match. Enter the same password.",
    badCredentials: "Email or password is incorrect. Please try again.",
    emailRegistered: "This email is already registered. Sign in instead.",
    rateLimited:
      "Too many sign-in attempts. Please wait 15 minutes and try again.",
    serverError: "The server is having trouble. Please try again shortly.",
    networkError:
      "Can't reach the server. Check your connection and try again.",
    unknownError: "Something went wrong. Please try again.",
    signInFailed: "Sign-in failed",
    signInUnavailable: "Sign-in unavailable",
    accountUnavailable: "Account unavailable",
    accountCreated: "Account created",
    welcomeToExp: "Welcome to Converyn.",
    welcomeBackToast: "Welcome back",
    signedInToast: "You're signed in to Converyn.",
    openingAccount: "Opening your account",
  },
  fil: {
    language: "Wika",
    accountNavigation: "Account",
    community: "Komunidad ng Converyn",
    firstNamePlaceholder: "Juan",
    lastNamePlaceholder: "Dela Cruz",
    createAccountLink: "Magrehistro",
    signInLink: "Mag-sign In",
    noAccountYet: "Wala pang account?",
    haveAccountYet: "May account ka na?",
    createOne: "Gumawa ng account",
    signInHere: "Mag-sign in",
    clientEyebrow: "Portal ng kliyente",
    loginTitle: "Maligayang Pagbabalik",
    workforceLoginEyebrow: "Converyn Workforce Portal",
    workforceLoginTitle: "Mag-sign in sa Portal ng Team",
    registerLead: "Magsimula ng proyekto.",
    registerTitle: "Gumawa ng account.",
    loginSubtitle:
      "Mag-sign in para pamahalaan ang mga kahilingan, aktibong proyekto, at usapan ng team.",
    workforceLoginSubtitle:
      "Ilagay ang iyong Converyn workforce credentials para ma-access ang mga operasyon.",
    workforceAccessHelp:
      "Kailangan ng workforce access? Makipag-ugnayan sa inyong Department Head.",
    registerSubtitle:
      "Magpapadala kami ng verification code sa iyong email. Ilagay ito para magawa ang iyong Converyn account.",
    firstName: "Pangalan",
    lastName: "Apelyido",
    contactNumber: "Numero ng telepono",
    emailAddress: "Email address",
    password: "Password",
    confirmPassword: "Kumpirmahin ang password",
    forgotPassword: "Nakalimutan ang password?",
    recoveryTitle: "I-reset ang iyong password",
    recoveryClientBody:
      "Hindi pa available ang pag-reset ng password sa email. Mag-email sa aming support team gamit ang email ng iyong account at tutulungan ka naming makapag-sign in muli.",
    recoveryWorkforceBody:
      "Ang inyong organisasyon ang namamahala sa mga team account. Hilingin sa isang Superadmin na i-reset ang iyong password sa Account Management, saka mag-sign in gamit ang bagong password na ibibigay nila.",
    recoveryEmailSupport: "Mag-email sa support",
    recoveryInstructions:
      "Ilagay ang email address ng iyong account para humiling ng reset link.",
    sendResetLink: "Magpadala ng reset link",
    resetLinkSent:
      "Kung puwedeng i-recover ang account sa email, magpapadala kami ng reset link. Tingnan ang spam folder kung hindi mo ito makita.",
    recoveryClientHelp:
      "Makipag-ugnayan sa support kung hindi mo pa rin ma-access ang iyong account.",
    recoveryWorkforceHelp:
      "Humingi ng tulong sa isang Superadmin kung hindi mo pa rin ma-access ang iyong account.",
    resetPasswordButton: "I-save ang bagong password",
    newPassword: "Bagong password",
    resetComplete:
      "Napalitan na ang iyong password. Maaari ka nang mag-sign in gamit ang bago mong password.",
    resetLinkInvalid: "Hindi wasto o nag-expire na ang reset link na ito.",
    requestNewLink: "Humiling ng bagong link",
    emailActionPending: "Sandali lang…",
    emailActionRateLimited:
      "Napakaraming kahilingan. Maghintay ng isang minuto at subukan muli.",
    verifyEmail: "I-verify ang iyong email",
    verificationInstructions:
      "Ilagay ang walong digit na code na ipinadala namin sa",
    verificationExpiry: "Mag-e-expire ang code sa loob ng 15 minuto.",
    verificationCode: "Verification code",
    verificationCodeRequired: "Ilagay ang walong digit na verification code.",
    verificationCodeInvalid:
      "Hindi wasto o nag-expire na ang code. Suriin ang code o humiling ng bago.",
    resendCode: "Magpadala ng bagong code",
    changeEmail: "Palitan ang email address",
    backToSignIn: "Bumalik sa pag-sign in",
    showPassword: "Ipakita ang",
    hidePassword: "Itago ang",
    passwordHint: "Gumamit ng hindi bababa sa 12 character.",
    signingIn: "Nag-si-sign in…",
    creatingAccount: "Gumagawa ng account…",
    signInButton: "Mag-sign In",
    createAccountButton: "Gumawa ng Account",
    workforcePortalPrompt: "Miyembro ng Converyn team?",
    workforcePortalLink: "Buksan ang portal ng team",
    clientPortalPrompt: "Naghahanap ng client services?",
    clientPortalLink: "Client sign in",
    workforceAccountRequired:
      "Gumamit ng Admin, Staff, o Superadmin account para ma-access ang portal ng team.",
    clientAccountRequired:
      "Para sa client accounts ang sign-in na ito. Gamitin ng mga miyembro ng Converyn team ang portal ng team.",
    about: "Tungkol sa Amin",
    terms: "Mga Tuntunin sa Paggamit",
    privacy: "Patakaran sa Privacy",
    cookies: "Patakaran sa Cookies",
    copyright: "Patakaran sa Copyright",
    firstNameRequired: "Ilagay ang iyong pangalan.",
    lastNameRequired: "Ilagay ang iyong apelyido.",
    nameCombinedLength:
      "Ang pinagsamang pangalan at apelyido ay dapat 100 character o mas kaunti.",
    nameInvalid:
      "Mga letra, espasyo, tuldok, kudlit o gitling lamang, at nagsisimula sa letra.",
    contactRequired: "Ilagay ang numero ng iyong telepono.",
    contactInvalid: "Maglagay ng 11 digit na nagsisimula sa 09 o 08.",
    emailRequired: "Ilagay ang iyong email address.",
    emailInvalid:
      "Maglagay ng wastong email address, gaya ng name@example.com.",
    passwordRequired: "Ilagay ang iyong password.",
    passwordShort: "Gumamit ng hindi bababa sa 12 character para sa password.",
    passwordCapital: "Magsama ng kahit isang malaking letra.",
    passwordLowercase: "Magsama ng kahit isang maliit na letra.",
    passwordNumber: "Magsama ng kahit isang numero.",
    passwordSpecial: "Magsama ng kahit isang espesyal na character.",
    passwordLong:
      "Masyadong mahaba ang password. Gumamit ng mas kaunting character.",
    confirmRequired: "Kumpirmahin ang iyong password.",
    passwordMismatch: "Hindi magkapareho ang mga password. Subukan muli.",
    badCredentials: "Mali ang email o password. Subukan muli.",
    emailRegistered: "Nairehistro na ang email na ito. Mag-sign in na lang.",
    rateLimited:
      "Napakaraming pagtatangkang mag-sign in. Maghintay ng 15 minuto at subukan muli.",
    serverError: "May problema ang server. Subukan muli maya-maya.",
    networkError:
      "Hindi maabot ang server. Suriin ang koneksyon at subukan muli.",
    unknownError: "May nangyaring mali. Subukan muli.",
    signInFailed: "Hindi nagtagumpay ang pag-sign in",
    signInUnavailable: "Hindi available ang pag-sign in",
    accountUnavailable: "Hindi available ang account",
    accountCreated: "Nagawa na ang account",
    welcomeToExp: "Maligayang pagdating sa Converyn.",
    welcomeBackToast: "Maligayang pagbabalik",
    signedInToast: "Naka-sign in ka na sa Converyn.",
    openingAccount: "Binubuksan ang iyong account",
  },
} as const

export type AuthCopy = typeof copy.en | typeof copy.fil

export function getAuthCopy(language: AuthLanguage): AuthCopy {
  return copy[language]
}
