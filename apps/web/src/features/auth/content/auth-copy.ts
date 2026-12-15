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
    community: "EXP Digital Solutions community",
    choosePhoto: "Choose photo",
    showPhoto: "Show photo",
    clientPhotoHero: {
      login: {
        title: ["Empower Your", "Digital Solutions", "Journey"],
        description:
          "Access powerful tools and insights to drive your campaigns forward. Sign in to continue your EXP Digital Solutions experience.",
      },
      register: {
        title: ["Join the", "EXP Digital Solutions Community"],
        description:
          "Create your account to start managing bookings and services with EXP Digital Solutions.",
      },
    },
    firstNamePlaceholder: "John",
    lastNamePlaceholder: "Doe",
    createAccountLink: "Register",
    signInLink: "Sign In",
    noAccountYet: "Don't have an account?",
    haveAccountYet: "Already have an account?",
    createOne: "Create one",
    signInHere: "Sign in",
    loginTitle: "Welcome back",
    loginSubtitle: "Unlock your personalized EXP journey by logging in below.",
    workforceLoginTitle: "Staff sign in",
    workforceEmailLabel: "Email",
    workforceSignInButton: "Sign in",
    registerTitle: "Create account",
    workforceLoginSubtitle: "Use your workforce credentials to continue.",
    workforceAccessHelp: "Need access? Contact your Department Head.",
    registerSubtitle: "Begin your digital journey with EXP today.",
    firstName: "First name",
    lastName: "Last name",
    contactNumber: "Contact number",
    emailAddress: "Email address",
    password: "Password",
    confirmPassword: "Confirm Password",
    forgotPassword: "Forgot password?",
    recoveryTitle: "Reset your password",
    checkEmailTitle: "Check your email",
    recoveryUnavailableTitle: "Password reset unavailable",
    newPasswordTitle: "Choose a new password",
    resetCompleteTitle: "Password updated",
    resetLinkInvalidTitle: "Reset link unavailable",
    recoveryClientBody:
      "Contact us for help signing in. Use the email address on your account.",
    recoveryWorkforceBody:
      "Ask a Superadmin to reset your password in Account Management.",
    recoveryContact: "Contact us",
    recoveryInstructions: "Enter your account email to get a reset link.",
    sendResetLink: "Send reset link",
    resetLinkSent:
      "If the account is eligible, we'll email a reset link. Check your spam folder if it doesn't arrive.",
    recoveryClientHelp: "Still need help?",
    recoveryWorkforceHelp:
      "Ask a Superadmin for help if you still can't access your account.",
    resetPasswordButton: "Save new password",
    newPassword: "New password",
    resetComplete: "You can now sign in with your new password.",
    resetLinkInvalid: "This reset link is invalid or expired.",
    requestNewLink: "Request a new link",
    emailActionPending: "Please wait…",
    emailActionRateLimited: "Too many requests. Wait a minute and try again.",
    verifyEmail: "Verify your email",
    verificationInstructions: "Enter the six-digit code we sent to",
    verificationExpiry: "The code expires in 15 minutes.",
    verificationCode: "Verification code",
    verificationCodeRequired: "Enter the six-digit verification code.",
    verificationCodeInvalid:
      "This code is invalid or expired. Check the code or send a new one.",
    resendCode: "Send a new code",
    changeEmail: "Change email address",
    codeAlreadySent: "We already sent a code to",
    codeAlreadySentHelp:
      "Complete this form to enter it, or use a different email address.",
    backToSignIn: "Back to sign in",
    showPassword: "Show",
    hidePassword: "Hide",
    passwordHint: "Use at least 12 characters.",
    signingIn: "Signing In…",
    creatingAccount: "Creating Account…",
    sendingVerificationCode: "Sending verification code…",
    verificationCodeSent: "Verification code sent",
    dismissToast: "Dismiss notification",
    signInButton: "Sign In",
    createAccountButton: "Create Account",
    workforcePortalPrompt: "EXP Digital Solutions team member?",
    workforcePortalLink: "Open the team portal",
    clientPortalPrompt: "Looking for client services?",
    clientPortalLink: "Client sign in",
    workforceAccountRequired:
      "Use an Admin, Staff, or Superadmin account to access the team portal.",
    clientAccountRequired:
      "This sign-in is for client accounts. EXP Digital Solutions team members should use the team portal.",
    about: "About",
    terms: "Terms of Use",
    agreeToTerms: "I agree to the",
    acknowledgePrivacy: "and acknowledge the",
    termsRequired: "Agree to the terms before creating your account.",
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
    contactInvalid:
      "Enter a valid contact number, such as 09123456789 or +63 912 345 6789.",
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
    registrationUnavailable:
      "New accounts can't be created right now. Contact us if you need one.",
    rateLimited:
      "Too many sign-in attempts. Please wait 15 minutes and try again.",
    serverError: "The server is having trouble. Please try again shortly.",
    networkError:
      "Can't reach the server. Check your connection and try again.",
    unknownError: "Something went wrong. Please try again.",
    signInFailed: "Sign-in failed",
    signInUnavailable: "Sign-in unavailable",
    accountDeactivated: "Account deactivated",
    workforceReactivationHelp:
      "Contact your administrator to request reactivation.",
    clientReactivationHelp: "Contact support to request reactivation.",
    accountUnavailable: "Account unavailable",
    accountCreated: "Account created",
    welcomeToExp: "Welcome to EXP Digital Solutions.",
    welcomeBackToast: "Welcome back",
    signedInToast: "You're signed in to EXP Digital Solutions.",
    openingAccount: "Opening your account",
    teamPortal: "Team Portal",
    checkingSession: "Checking your session…",
    sessionCheckFailed: "We couldn't check your session. Please try again.",
    tryAgain: "Try again",
    rightsReserved: "All rights reserved.",
  },
  fil: {
    language: "Wika",
    accountNavigation: "Account",
    community: "Komunidad ng EXP Digital Solutions",
    choosePhoto: "Pumili ng larawan",
    showPhoto: "Ipakita ang larawan",
    clientPhotoHero: {
      login: {
        title: ["Paunlarin ang Iyong", "Digital na Paglalakbay", "Ngayon"],
        description:
          "Gamitin ang mga tool at insight para mapalago ang iyong mga campaign. Mag-sign in para magpatuloy sa EXP Digital Solutions.",
      },
      register: {
        title: ["Sumali sa", "EXP Digital Solutions Community"],
        description:
          "Gumawa ng account para pamahalaan ang mga booking at serbisyo sa EXP Digital Solutions.",
      },
    },
    firstNamePlaceholder: "Juan",
    lastNamePlaceholder: "Dela Cruz",
    createAccountLink: "Magrehistro",
    signInLink: "Mag-sign In",
    noAccountYet: "Wala pang account?",
    haveAccountYet: "May account ka na?",
    createOne: "Gumawa ng account",
    signInHere: "Mag-sign in",
    loginTitle: "Maligayang Pagbabalik",
    loginSubtitle:
      "Simulan ang iyong natatanging EXP journey sa pag-sign in sa ibaba.",
    workforceLoginTitle: "Mag-sign in sa Portal ng Team",
    workforceEmailLabel: "Email",
    workforceSignInButton: "Mag-sign in",
    registerTitle: "Gumawa ng account",
    workforceLoginSubtitle:
      "Gamitin ang iyong workforce credentials para magpatuloy.",
    workforceAccessHelp:
      "Kailangan ng access? Kontakin ang iyong Department Head.",
    registerSubtitle:
      "Simulan ang iyong digital journey kasama ang EXP ngayon.",
    firstName: "Pangalan",
    lastName: "Apelyido",
    contactNumber: "Numero ng telepono",
    emailAddress: "Email address",
    password: "Password",
    confirmPassword: "Kumpirmahin ang password",
    forgotPassword: "Nakalimutan ang password?",
    recoveryTitle: "I-reset ang iyong password",
    checkEmailTitle: "Tingnan ang iyong email",
    recoveryUnavailableTitle: "Hindi available ang pag-reset ng password",
    newPasswordTitle: "Pumili ng bagong password",
    resetCompleteTitle: "Napalitan na ang password",
    resetLinkInvalidTitle: "Hindi magamit ang reset link",
    recoveryClientBody:
      "Makipag-ugnayan sa amin para matulungang makapag-sign in. Gamitin ang email ng iyong account.",
    recoveryWorkforceBody:
      "Hilingin sa isang Superadmin na i-reset ang iyong password sa Account Management.",
    recoveryContact: "Makipag-ugnayan sa amin",
    recoveryInstructions:
      "Ilagay ang email ng iyong account para makatanggap ng reset link.",
    sendResetLink: "Magpadala ng reset link",
    resetLinkSent:
      "Kung puwedeng i-recover ang account sa email, magpapadala kami ng reset link. Tingnan ang spam folder kung hindi mo ito makita.",
    recoveryClientHelp: "Kailangan pa ng tulong?",
    recoveryWorkforceHelp:
      "Humingi ng tulong sa isang Superadmin kung hindi mo pa rin ma-access ang iyong account.",
    resetPasswordButton: "I-save ang bagong password",
    newPassword: "Bagong password",
    resetComplete: "Maaari ka nang mag-sign in gamit ang bago mong password.",
    resetLinkInvalid: "Hindi wasto o nag-expire na ang reset link na ito.",
    requestNewLink: "Humiling ng bagong link",
    emailActionPending: "Sandali lang…",
    emailActionRateLimited:
      "Napakaraming kahilingan. Maghintay ng isang minuto at subukan muli.",
    verifyEmail: "I-verify ang iyong email",
    verificationInstructions:
      "Ilagay ang anim na digit na code na ipinadala namin sa",
    verificationExpiry: "Mag-e-expire ang code sa loob ng 15 minuto.",
    verificationCode: "Verification code",
    verificationCodeRequired: "Ilagay ang anim na digit na verification code.",
    verificationCodeInvalid:
      "Hindi wasto o nag-expire na ang code. Suriin ang code o humiling ng bago.",
    resendCode: "Magpadala ng bagong code",
    changeEmail: "Palitan ang email address",
    codeAlreadySent: "Nagpadala na kami ng code sa",
    codeAlreadySentHelp:
      "Kumpletuhin ang form na ito para ilagay ang code, o gumamit ng ibang email address.",
    backToSignIn: "Bumalik sa pag-sign in",
    showPassword: "Ipakita ang",
    hidePassword: "Itago ang",
    passwordHint: "Gumamit ng hindi bababa sa 12 character.",
    signingIn: "Nag-si-sign in…",
    creatingAccount: "Gumagawa ng account…",
    sendingVerificationCode: "Nagpapadala ng verification code…",
    verificationCodeSent: "Naipadala na ang verification code",
    dismissToast: "Isara ang abiso",
    signInButton: "Mag-sign In",
    createAccountButton: "Gumawa ng Account",
    workforcePortalPrompt: "Miyembro ng EXP Digital Solutions team?",
    workforcePortalLink: "Buksan ang portal ng team",
    clientPortalPrompt: "Naghahanap ng client services?",
    clientPortalLink: "Client sign in",
    workforceAccountRequired:
      "Gumamit ng Admin, Staff, o Superadmin account para ma-access ang portal ng team.",
    clientAccountRequired:
      "Para sa client accounts ang sign-in na ito. Gamitin ng mga miyembro ng EXP Digital Solutions team ang portal ng team.",
    about: "Tungkol sa Amin",
    terms: "Mga Tuntunin sa Paggamit",
    agreeToTerms: "Sumasang-ayon ako sa",
    acknowledgePrivacy: "at kinikilala ang",
    termsRequired: "Sumang-ayon sa mga tuntunin bago gumawa ng account.",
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
    contactInvalid:
      "Maglagay ng wastong numero ng telepono, gaya ng 09123456789 o +63 912 345 6789.",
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
    registrationUnavailable:
      "Hindi pa makakagawa ng bagong account sa ngayon. Makipag-ugnayan sa amin kung kailangan mo nito.",
    rateLimited:
      "Napakaraming pagtatangkang mag-sign in. Maghintay ng 15 minuto at subukan muli.",
    serverError: "May problema ang server. Subukan muli maya-maya.",
    networkError:
      "Hindi maabot ang server. Suriin ang koneksyon at subukan muli.",
    unknownError: "May nangyaring mali. Subukan muli.",
    signInFailed: "Hindi nagtagumpay ang pag-sign in",
    signInUnavailable: "Hindi available ang pag-sign in",
    accountDeactivated: "Na-deactivate ang account",
    workforceReactivationHelp:
      "Kontakin ang iyong administrator para hilinging i-reactivate ang account mo.",
    clientReactivationHelp:
      "Kontakin ang support para hilinging i-reactivate ang account mo.",
    accountUnavailable: "Hindi available ang account",
    accountCreated: "Nagawa na ang account",
    welcomeToExp: "Maligayang pagdating sa EXP Digital Solutions.",
    welcomeBackToast: "Maligayang pagbabalik",
    signedInToast: "Naka-sign in ka na sa EXP Digital Solutions.",
    openingAccount: "Binubuksan ang iyong account",
    teamPortal: "Portal ng Team",
    checkingSession: "Sinusuri ang iyong session…",
    sessionCheckFailed: "Hindi namin masuri ang iyong session. Subukan muli.",
    tryAgain: "Subukan muli",
    rightsReserved: "Nakalaan ang lahat ng karapatan.",
  },
} as const

export type AuthCopy = typeof copy.en | typeof copy.fil

export function getAuthCopy(language: AuthLanguage): AuthCopy {
  return copy[language]
}
