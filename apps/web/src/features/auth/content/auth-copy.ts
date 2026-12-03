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
    fullNamePlaceholder: "John Doe",
    createAccountLink: "Register",
    signInLink: "Sign In",
    noAccountYet: "Don't have an account?",
    haveAccountYet: "Already have an account?",
    createOne: "Create one",
    signInHere: "Sign in",
    loginTitle: "Welcome Back",
    workforceLoginEyebrow: "Converyn Workforce Portal",
    workforceLoginTitle: "Sign in to Team Portal",
    registerTitle: "Create Account",
    loginSubtitle: "Sign in to your Converyn client account",
    workforceLoginSubtitle:
      "Enter your Converyn workforce credentials to access operations.",
    registerSubtitle:
      "Create your Converyn account to continue your inquiry or booking.",
    loginHeroLine1: "Empower Your",
    loginHeroLine2: "Digital Solutions",
    loginHeroLine3: "Journey",
    loginHeroDescription:
      "Access powerful tools and insights to drive your campaigns forward. Sign in to continue your Converyn experience.",
    workforceHeroLine1: "One Team,",
    workforceHeroLine2: "Connected Work",
    workforceHeroLine3: "In One Place",
    workforceHeroDescription:
      "Manage operations, collaborate across teams, and keep every Converyn project moving forward.",
    registerHeroLine1: "Join the",
    registerHeroLine2: "Converyn Community",
    registerHeroLine3: "Today",
    registerHeroDescription:
      "Create your account to start managing bookings and services with Converyn.",
    choosePhoto: "Choose photo",
    showPhoto: "Show photo",
    fullName: "Full name",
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
    nameRequired: "Enter your full name.",
    nameLength: "Name must be 2 to 100 characters.",
    nameInvalid: "Letters, spaces, hyphens, apostrophes and periods only.",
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
    fullNamePlaceholder: "Juan Dela Cruz",
    createAccountLink: "Magrehistro",
    signInLink: "Mag-sign In",
    noAccountYet: "Wala pang account?",
    haveAccountYet: "May account ka na?",
    createOne: "Gumawa ng account",
    signInHere: "Mag-sign in",
    loginTitle: "Maligayang Pagbabalik",
    workforceLoginEyebrow: "Converyn Workforce Portal",
    workforceLoginTitle: "Mag-sign in sa Portal ng Team",
    registerTitle: "Gumawa ng Account",
    loginSubtitle: "Mag-sign in sa iyong Converyn client account",
    workforceLoginSubtitle:
      "Ilagay ang iyong Converyn workforce credentials para ma-access ang mga operasyon.",
    registerSubtitle: "Gumawa ng iyong Converyn account",
    loginHeroLine1: "Paunlarin ang Iyong",
    loginHeroLine2: "Digital na Paglalakbay",
    loginHeroLine3: "Ngayon",
    loginHeroDescription:
      "Gamitin ang mga tool at insight para mapalago ang iyong mga campaign. Mag-sign in para magpatuloy sa Converyn.",
    workforceHeroLine1: "Isang Team,",
    workforceHeroLine2: "Magkakaugnay na Trabaho",
    workforceHeroLine3: "Sa Iisang Lugar",
    workforceHeroDescription:
      "Pamahalaan ang operasyon, makipagtulungan sa mga team, at panatilihing umuusad ang bawat proyekto ng Converyn.",
    registerHeroLine1: "Sumali sa",
    registerHeroLine2: "Converyn Community",
    registerHeroLine3: "Ngayon",
    registerHeroDescription:
      "Gumawa ng account para pamahalaan ang mga booking at serbisyo sa Converyn.",
    choosePhoto: "Pumili ng larawan",
    showPhoto: "Ipakita ang larawan",
    fullName: "Buong pangalan",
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
    nameRequired: "Ilagay ang iyong buong pangalan.",
    nameLength: "Dapat 2 hanggang 100 character ang pangalan.",
    nameInvalid: "Mga letra, espasyo, gitling, apostrophe at tuldok lamang.",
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
