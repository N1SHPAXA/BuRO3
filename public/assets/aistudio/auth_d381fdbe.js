// ===== AUTH SCREEN HANDLING =====
let unsubChats = null;
let recaptchaVerifier = null;
let otpSent = false;
let resendTimer = null;
let resendSeconds = 0;

function showAuthScreen() {
    hideSigninForm();
    hideOtpForm();
    if (!window.firebaseAuth) {
        startLocalSession();
        return;
    }
    const screen = document.getElementById("authScreen");
    if (screen) screen.style.display = "flex";
}

function showSigninForm() {
    const signup = document.getElementById("authScreen");
    const signin = document.getElementById("authScreenSignin");
    if (signup) signup.style.display = "none";
    if (signin) signin.style.display = "flex";
}

function hideSigninForm() {
    const signin = document.getElementById("authScreenSignin");
    if (signin) signin.style.display = "none";
}

function hideAuthScreen() {
    const signup = document.getElementById("authScreen");
    const signin = document.getElementById("authScreenSignin");
    const otp = document.getElementById("authScreenOtp");
    if (signup) signup.style.display = "none";
    if (signin) signin.style.display = "none";
    if (otp) otp.style.display = "none";
}

function openAuthScreen() {
    const signup = document.getElementById("authScreen");
    const signin = document.getElementById("authScreenSignin");
    const otp = document.getElementById("authScreenOtp");
    if (signup) signup.style.display = "flex";
    if (signin) signin.style.display = "none";
    if (otp) otp.style.display = "none";
}

function showPhoneForm() {
    const signup = document.getElementById("authScreen");
    const signin = document.getElementById("authScreenSignin");
    const phone = document.getElementById("authScreenPhone");
    if (signup) signup.style.display = "none";
    if (signin) signin.style.display = "none";
    if (phone) phone.style.display = "flex";
    const input = document.getElementById("phoneNumber");
    if (input) input.focus();
}

// ===== OTP SCREEN =====
function showOtpForm(phoneNumber, verificationId) {
    window.otpPhoneNumber = phoneNumber;
    window.otpVerificationId = verificationId;
    otpSent = true;

    const signup = document.getElementById("authScreen");
    const signin = document.getElementById("authScreenSignin");
    const otp = document.getElementById("authScreenOtp");

    if (signup) signup.style.display = "none";
    if (signin) signin.style.display = "none";
    if (otp) {
        otp.style.display = "flex";
        const codeInput = document.getElementById("otpCode");
        if (codeInput) {
            codeInput.value = "";
            codeInput.focus();
        }
    }

    startResendCountdown();
}

function hideOtpForm() {
    const otp = document.getElementById("authScreenOtp");
    if (otp) otp.style.display = "none";
    if (resendTimer) {
        clearInterval(resendTimer);
        resendTimer = null;
    }
    otpSent = false;
}

function startResendCountdown() {
    resendSeconds = 30;
    const btn = document.getElementById("otpResend");
    if (!btn) return;

    btn.disabled = true;
    btn.textContent = `Resend in ${resendSeconds}s`;

    if (resendTimer) clearInterval(resendTimer);

    resendTimer = setInterval(() => {
        resendSeconds--;
        if (resendSeconds <= 0) {
            clearInterval(resendTimer);
            resendTimer = null;
            btn.disabled = false;
            btn.textContent = "Resend code";
        } else {
            btn.textContent = `Resend in ${resendSeconds}s`;
        }
    }, 1000);
}

// ===== SETUP RECAPTCHA =====
function setupRecaptcha() {
    if (recaptchaVerifier) return recaptchaVerifier;

    const container = document.getElementById("recaptcha-container");
    if (!container) return null;

    // Destroy any existing one first
    if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        window.recaptchaVerifier = null;
    }

    recaptchaVerifier = new firebase.auth.RecaptchaVerifier(
        "recaptcha-container",
        {
            size: "invisible",
            callback: () => {
                // reCAPTCHA solved — enable phone auth button
                const btn = document.getElementById("phoneSendBtn");
                if (btn) btn.disabled = false;
            },
            "expired-callback": () => {
                // Reset reCAPTCHA
                if (recaptchaVerifier) {
                    recaptchaVerifier.clear();
                    recaptchaVerifier = null;
                }
                const btn = document.getElementById("phoneSendBtn");
                if (btn) btn.disabled = true;
            },
        },
        window.firebaseAuth
    );

    window.recaptchaVerifier = recaptchaVerifier;
    return recaptchaVerifier;
}

// ===== PHONE AUTH: SEND OTP =====
function sendPhoneOtp() {
    const phoneInput = document.getElementById("phoneNumber");
    const phone = phoneInput?.value.trim();

    if (!phone || !phone.startsWith("+")) {
        showAuthToast("Enter phone number with country code (e.g. +14155552671)", true);
        return;
    }

    const btn = document.getElementById("phoneSendBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Sending...";
    }

    const verifier = setupRecaptcha();
    if (!verifier) {
        showAuthToast("reCAPTCHA setup failed. Check your Firebase config.", true);
        if (btn) {
            btn.disabled = false;
            btn.textContent = "Send OTP";
        }
        return;
    }

    window.firebaseAuth
        .signInWithPhoneNumber(phone, verifier)
        .then((result) => {
            window.confirmationResult = result;
            showOtpForm(phone, result.verificationId);
            if (btn) {
                btn.disabled = false;
                btn.textContent = "Send OTP";
            }
        })
        .catch((error) => {
            showAuthToast(friendlyAuthError(error), true);
            // Reset reCAPTCHA so user can try again
            if (recaptchaVerifier) {
                recaptchaVerifier.clear();
                recaptchaVerifier = null;
            }
            if (btn) {
                btn.disabled = false;
                btn.textContent = "Send OTP";
            }
        });
}

// ===== PHONE AUTH: VERIFY OTP =====
function verifyPhoneOtp() {
    const codeInput = document.getElementById("otpCode");
    const code = codeInput?.value.trim();

    if (!code || code.length < 6) {
        showAuthToast("Enter the 6-digit code from SMS.", true);
        return;
    }

    if (!window.confirmationResult) {
        showAuthToast("No OTP request found. Please try sending again.", true);
        return;
    }

    const btn = document.getElementById("otpVerifyBtn");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Verifying...";
    }

    window.confirmationResult
        .confirm(code)
        .then((result) => {
            const user = result.user;
            if (window.firebaseDb) {
                window.firebaseDb
                    .collection("users")
                    .doc(user.uid)
                    .set(
                        {
                            phone: user.phoneNumber || "",
                            createdAt: Date.now(),
                            lastLogin: Date.now()
                        },
                        { merge: true }
                    )
                    .catch(() => {});
            }
            hideOtpForm();
            if (btn) {
                btn.disabled = false;
                btn.textContent = "Verify";
            }
        })
        .catch((error) => {
            showAuthToast(friendlyAuthError(error), true);
            if (btn) {
                btn.disabled = false;
                btn.textContent = "Verify";
            }
        });
}

// ===== SESSION START =====
function startAuthenticatedSession(user) {
    window.currentUser = {
        uid: user.uid,
        displayName: user.displayName || user.email?.split("@")[0] || (user.phoneNumber ? "Phone User" : "NepeX User"),
        email: user.email || "",
        photoURL: user.photoURL || "",
        phone: user.phoneNumber || ""
    };

    hideAuthScreen();
    updateProfileUI();
    subscribeToChats();
}

function startLocalSession() {
    window.currentUser = {
        uid: "local",
        displayName: "Local User",
        email: "",
        photoURL: "",
        phone: ""
    };

    hideAuthScreen();
    updateProfileUI();

    const stored = localStorage.getItem("miniAIChats");
    try {
        chats = stored ? JSON.parse(stored) : [];
    } catch (e) {
        chats = [];
    }
    activeChatId = null;
    renderHistory();
    newChat();
}

function updateProfileUI() {
    const u = window.currentUser;
    if (!u) return;

    const nameEl = document.querySelector(".profile strong");
    const avatarEl = document.querySelector(".avatar");
    const initial = (u.displayName || "U").charAt(0).toUpperCase();

    if (nameEl) nameEl.textContent = u.displayName || "My Account";
    if (avatarEl) {
        avatarEl.textContent = initial;
        if (u.photoURL) {
            avatarEl.style.backgroundImage = `url("${u.photoURL}")`;
            avatarEl.style.backgroundSize = "cover";
            avatarEl.style.color = "transparent";
        }
    }
}

// ===== EMAIL / PASSWORD AUTH =====
function signupUser(email, password, name) {
    return window.firebaseAuth
        .createUserWithEmailAndPassword(email, password)
        .then((result) => {
            if (name) {
                return result.user.updateProfile({ displayName: name }).then(() => result);
            }
            return result;
        })
        .then((result) => {
            if (window.firebaseDb) {
                window.firebaseDb
                    .collection("users")
                    .doc(result.user.uid)
                    .set(
                        {
                            name: name || "",
                            email: result.user.email,
                            createdAt: Date.now()
                        },
                        { merge: true }
                    )
                    .catch(() => {});
            }
            return result;
        });
}

function signinUser(email, password) {
    return window.firebaseAuth.signInWithEmailAndPassword(email, password);
}

// ===== GOOGLE SIGN-IN =====
function signInWithGoogle() {
    const provider = new firebase.auth.GoogleAuthProvider();
    return window.firebaseAuth
        .signInWithPopup(provider)
        .then((result) => {
            const user = result.user;
            if (window.firebaseDb) {
                window.firebaseDb
                    .collection("users")
                    .doc(user.uid)
                    .set(
                        {
                            name: user.displayName || "",
                            email: user.email || "",
                            photoURL: user.photoURL || "",
                            lastLogin: Date.now()
                        },
                        { merge: true }
                    )
                    .catch(() => {});
            }
            return result;
        });
}

function signOutUser() {
    if (!window.firebaseAuth) return Promise.resolve();
    return window.firebaseAuth.signOut().then(() => {
        location.reload();
    });
}

// ===== AUTH STATE LISTENER =====
function initAuthListener() {
    if (!window.firebaseAuth) {
        startLocalSession();
        return;
    }

    window.firebaseAuth.onAuthStateChanged((user) => {
        if (user) {
            startAuthenticatedSession(user);
        } else {
            window.currentUser = null;
            chats = [];
            activeChatId = null;
            if (unsubChats) {
                unsubChats();
                unsubChats = null;
            }
            renderHistory();
            openAuthScreen();
        }
    });
}

// ===== FIRESTORE CHAT SYNC =====
function chatsCollection() {
    return window.firebaseDb
        .collection("users")
        .doc(window.currentUser.uid)
        .collection("chats");
}

function renderActiveChat() {
    const chat = getActiveChat();
    if (!chat) {
        showWelcome();
        return;
    }

    const chatbox = document.getElementById("chatbox");
    const welcomeEl = document.getElementById("welcome");
    const thinkingIndicator = document.getElementById("thinkingIndicator");

    if (welcomeEl) welcomeEl.style.display = "none";

    if (chatbox) {
        chatbox.innerHTML = "";
        chat.messages.forEach((msg) => addMessage(msg.text, msg.type));
        if (thinkingIndicator) {
            thinkingIndicator.style.display = "none";
            chatbox.appendChild(thinkingIndicator);
        }
    }
}

function showWelcome() {
    const chatbox = document.getElementById("chatbox");
    const welcomeEl = document.getElementById("welcome");
    const thinkingIndicator = document.getElementById("thinkingIndicator");

    if (welcomeEl) welcomeEl.style.display = "block";
    if (chatbox) {
        chatbox.innerHTML = "";
        if (thinkingIndicator) {
            thinkingIndicator.style.display = "none";
            chatbox.appendChild(thinkingIndicator);
        }
    }
}

function subscribeToChats() {
    if (!window.firebaseDb) return;

    if (unsubChats) unsubChats();

    unsubChats = chatsCollection()
        .orderBy("updatedAt", "desc")
        .onSnapshot(
            (snapshot) => {
                const incoming = [];
                snapshot.forEach((doc) => {
                    const data = doc.data();
                    incoming.push({
                        id: doc.id,
                        title: data.title || "New chat",
                        messages: data.messages || [],
                        updatedAt: data.updatedAt || 0
                    });
                });

                chats = incoming;

                if (activeChatId) {
                    const stillThere = chats.find((c) => c.id === activeChatId);
                    if (stillThere) {
                        renderActiveChat();
                    } else {
                        activeChatId = null;
                        showWelcome();
                    }
                }
                renderHistory();
            },
            () => {
                const stored = localStorage.getItem("miniAIChats");
                chats = stored ? JSON.parse(stored) : [];
                renderHistory();
            }
        );
}

function saveUserChats() {
    localStorage.setItem("miniAIChats", JSON.stringify(chats));

    if (!window.firebaseDb || !window.currentUser) return;
    if (!activeChatId) return;

    const chat = getActiveChat();
    if (!chat) return;

    chatsCollection()
        .doc(chat.id)
        .set(
            {
                title: chat.title,
                messages: chat.messages,
                updatedAt: Date.now()
            },
            { merge: true }
        )
        .catch(() => {});
}

function deleteUserChat(id) {
    if (!window.firebaseDb || !window.currentUser) return;
    chatsCollection()
        .doc(id)
        .delete()
        .catch(() => {});
}

// ===== FORM HANDLERS =====
function showAuthToast(message, isError) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    el.style.borderColor = isError ? "rgba(255,140,140,.5)" : "rgba(178,154,255,.35)";
    clearTimeout(window.authToastTimer);
    window.authToastTimer = setTimeout(() => {
        el.classList.remove("show");
    }, 4000);
}

function handleSignupSubmit(event) {
    event.preventDefault();
    const name = document.getElementById("authName")?.value.trim();
    const email = document.getElementById("authEmail")?.value.trim();
    const password = document.getElementById("authPassword")?.value;

    if (!email || !password) {
        showAuthToast("Please enter an email and password.", true);
        return;
    }
    if (password.length < 6) {
        showAuthToast("Password must be at least 6 characters.", true);
        return;
    }

    signupUser(email, password, name).catch((error) => {
        showAuthToast(friendlyAuthError(error), true);
    });
}

function handleSigninSubmit(event) {
    event.preventDefault();
    const email = document.getElementById("authEmailSignin")?.value.trim();
    const password = document.getElementById("authPasswordSignin")?.value;

    if (!email || !password) {
        showAuthToast("Please enter an email and password.", true);
        return;
    }

    signinUser(email, password).catch((error) => {
        showAuthToast(friendlyAuthError(error), true);
    });
}

function handleResendOtp() {
    if (!window.otpPhoneNumber) return;

    // Reset reCAPTCHA and request a new code
    if (recaptchaVerifier) {
        recaptchaVerifier.clear();
        recaptchaVerifier = null;
    }

    const verifier = setupRecaptcha();
    if (!verifier) {
        showAuthToast("reCAPTCHA setup failed.", true);
        return;
    }

    window.firebaseAuth
        .signInWithPhoneNumber(window.otpPhoneNumber, verifier)
        .then((result) => {
            window.confirmationResult = result;
            startResendCountdown();
            showAuthToast("New code sent to " + window.otpPhoneNumber);
        })
        .catch((error) => {
            showAuthToast(friendlyAuthError(error), true);
        });
}

function friendlyAuthError(error) {
    const code = error?.code || "";
    if (code.includes("email-already-in-use")) return "That email is already registered. Try signing in.";
    if (code.includes("invalid-email")) return "That email address looks invalid.";
    if (code.includes("weak-password")) return "Password is too weak — use at least 6 characters.";
    if (code.includes("user-not-found")) return "No account found with that email.";
    if (code.includes("wrong-password") || code.includes("invalid-credential")) return "Incorrect email or password.";
    if (code.includes("popup-closed-by-user")) return "Google sign-in was cancelled.";
    if (code.includes("unauthorized-domain")) return "This domain is not authorized for Google sign-in. Add it in Firebase Console → Authentication → Settings.";
    if (code.includes("operation-not-allowed")) return "This sign-in method is not enabled in Firebase Console.";
    if (code.includes("invalid-verification-code")) return "That code is wrong or expired. Try sending a new one.";
    if (code.includes("too-many-requests")) return "Too many attempts. Please wait a minute and try again.";
    if (code.includes("quota-exceeded")) return "SMS quota exceeded. Check your Firebase billing.";
    return error?.message || "Something went wrong. Please try again.";
}

// ===== GLOBAL EXPORTS =====
window.showAuthScreen = showAuthScreen;
window.showSigninForm = showSigninForm;
window.openAuthScreen = openAuthScreen;
window.initAuthListener = initAuthListener;
window.signInWithGoogle = signInWithGoogle;
window.signOutUser = signOutUser;
window.sendPhoneOtp = sendPhoneOtp;
window.verifyPhoneOtp = verifyPhoneOtp;
window.handleResendOtp = handleResendOtp;
window.handleSignupSubmit = handleSignupSubmit;
window.handleSigninSubmit = handleSigninSubmit;
window.saveUserChats = saveUserChats;
window.deleteUserChat = deleteUserChat;
window.showPhoneForm = showPhoneForm;