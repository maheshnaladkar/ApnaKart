import { EXTRA } from "./i18n.extra.js";
import { FEATURES } from "./i18n.features.js";
import { VENDOR_STRINGS } from "./i18n.vendor.js";
import { OFFERS } from "./i18n.offers.js";
import { ENGAGE } from "./i18n.engage.js";
import { DELIVERY } from "./i18n.delivery.js";
import { BATCH } from "./i18n.batch.js";
import { ROUTE } from "./i18n.route.js";
import { PREP } from "./i18n.prep.js";
import { UNITS } from "./i18n.units.js";
import { DEALS } from "./i18n.deals.js";
import { LOYALTY } from "./i18n.loyalty.js";
import { PARTNER } from "./i18n.partner.js";
import { DM } from "./i18n.dm.js";
import { TRACK } from "./i18n.track.js";
import { AVAIL } from "./i18n.avail.js";
import { OTP } from "./i18n.otp.js";
import { SHELL } from "./i18n.shell.js";
import { VENDORX } from "./i18n.vendorx.js";
import { PICKUP } from "./i18n.pickup.js";
import { NAMES } from "./i18n.names.js";
import { RECEIPT } from "./i18n.receipt.js";
import { INSTALL } from "./i18n.install.js";
import { CHECKOUT } from "./i18n.checkout.js";
import { COMPARE } from "./i18n.compare.js";
import { FRESH } from "./i18n.fresh.js";
import { SUBCAT } from "./i18n.subcat.js";
import { BANNER } from "./i18n.banner.js";
import { HELP } from "./i18n.help.js";
import { COMMISSION } from "./i18n.commission.js";
import { FRAUD } from "./i18n.fraud.js";
import { SEARCHLINKS } from "./i18n.searchlinks.js";
import { FOOTER } from "./i18n.footer.js";
import { FOOTERADMIN } from "./i18n.footeradmin.js";
import { SITEFOOTERADMIN } from "./i18n.sitefooteradmin.js";
import { ADS } from "./i18n.ads.js";
import { AREASTOCK } from "./i18n.areastock.js";
import { RETURNS } from "./i18n.returns.js";
import { ISSUES } from "./i18n.issues.js";
import { BATCHES } from "./i18n.batches.js";
import { CHAT, VOICE } from "./i18n.chat.js";
import { PROFIT } from "./i18n.profit.js";
import { createContext, useContext, useState, useEffect, createElement } from "react";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "mr", label: "मराठी" },
  { code: "hi", label: "हिन्दी" }
];

const T = {
  en: {
    tagline: "Apna Bazaar, Apni Cart", brandSub: "Your neighbourhood store",
    logout: "Logout", loggedOut: "You have logged out.", welcome: "Welcome to ApnaKart",
    heroEyebrow: "LOCAL SHOPPING, MADE SIMPLE", heroTitle1: "Everything your home needs,", heroTitle2: "closer than ever.",
    heroText: "Discover trusted neighbourhood shops, fresh groceries and everyday essentials on ApnaKart.",
    pill1: "✓ Local vendors", pill2: "✓ Easy ordering", pill3: "✓ Cash on Delivery",
    login: "Login", createAccount: "Create account", welcomeBack: "Welcome back", joinUs: "Join ApnaKart",
    loginSub: "Login to continue shopping", registerSub: "Choose your account role to get started",
    fullName: "Full name", fullNamePh: "Your full name", mobile: "Mobile number", mobilePh: "10-digit mobile number",
    chooseRole: "Choose account role", shopName: "Shop name", shopNamePh: "Your shop name",
    addressArea: "Address / service area", addressPh: "Area, city", email: "Email address", password: "Password", passwordPh: "At least 8 characters",
    pleaseWait: "Please wait", authFine: "Admin accounts are created securely by the platform owner. Vendor and delivery accounts require admin approval.",
    customer: "Customer", customerDesc: "Buy groceries and track orders",
    vendor: "Vendor", vendorDesc: "Register your shop and sell products",
    delivery: "Delivery Partner", deliveryDesc: "Deliver local customer orders", admin: "Admin",
    yourSpace: "YOUR APNAKART SPACE", hello: "Hello", signedInAs: "You are signed in as", accountActive: "Account active", approvalPending: "Approval pending",
    shopGroceries: "Shop groceries", orderNow: "Order now", localVendor: "Local vendor", myOrders: "My orders", noOrders: "No orders yet.",
    noProducts: "No products available yet.",
    vendorApproval: "Vendor approval in progress", vendorApprovalText: "Your shop account is waiting for admin verification. You can add products after approval.",
    addProduct: "Add a product", productName: "Product name", description: "Description", category: "Category", price: "Price (₹)", stock: "Stock",
    productImage: "Product image (JPG, PNG, WEBP; max 5 MB)", publish: "Publish product", productAdded: "Product added successfully", vendorOrders: "Vendor orders",
    deliveryTasks: "Delivery tasks", adminCentre: "Admin control centre", users: "Users", pendingApprovals: "Pending approvals", activeProducts: "Active products", orders: "Orders",
    pendingTitle: "Pending vendor / delivery approvals", noPending: "No pending accounts.", approve: "Approve", reject: "Reject", allOrders: "All orders",
    order: "Order", customerWord: "Customer",
    cat_Groceries: "Groceries", cat_Fruits: "Fruits", cat_Vegetables: "Vegetables", cat_Dairy: "Dairy", cat_Bakery: "Bakery", cat_Snacks: "Snacks", cat_Beverages: "Beverages", cat_Household: "Household",
    st_placed: "Placed", st_accepted: "Accepted", st_packed: "Packed", st_out_for_delivery: "Out for delivery", st_delivered: "Delivered", st_cancelled: "Cancelled",
    // Checkout / COD
    checkout: "Checkout", qty: "Quantity", deliveryAddress: "Delivery address", deliveryAddressPh: "House no., street, area, city, PIN",
    paymentMethod: "Payment method", cod: "Cash on Delivery (COD)", codNote: "Pay in cash to the delivery partner when your order arrives. Online payment is not available.",
    orderTotal: "Total to pay", placeOrderCod: "Place order (Pay on delivery)", cancel: "Cancel",
    orderPlaced: "Order placed. Please keep cash ready for delivery.",
    payment: "Payment", payCod: "Cash on Delivery", payPending: "Cash to be collected", payPaid: "Cash collected",
    language: "Language",
    // Server messages
    "Name, email and password are required": "Name, email and password are required",
    "Password must be at least 8 characters": "Password must be at least 8 characters",
    "Invalid public account role": "Invalid account role",
    "Email is already registered": "Email is already registered",
    "Could not create account": "Could not create account",
    "Invalid email or password": "Invalid email or password",
    "Account is disabled": "Account is disabled",
    "Please log in": "Please log in",
    "Account unavailable": "Account unavailable",
    "Invalid or expired session": "Invalid or expired session",
    "You do not have permission": "You do not have permission",
    "Your account is waiting for admin approval": "Your account is waiting for admin approval",
    "Approval candidate not found": "Account not found",
    "Name, category and price are required": "Name, category and price are required",
    "Product not found": "Product not found", "Not your product": "Not your product", "Product removed": "Product removed",
    "Cart items and delivery address are required": "Items and delivery address are required",
    "A product is unavailable": "A product is unavailable",
    "Only Cash on Delivery is available": "Only Cash on Delivery is available",
    "Order not found": "Order not found", "Not your order": "Not your order", "Invalid status": "Invalid status",
    "Invalid delivery update": "Invalid delivery update", "Assigned to another partner": "Assigned to another partner",
    "Order is already closed": "This order is already closed",
    insufficientStock: "Insufficient stock for", somethingWrong: "Something went wrong"
  },
  mr: {
    tagline: "अपना बाजार, अपनी कार्ट", brandSub: "तुमचे शेजारचे दुकान",
    logout: "लॉगआउट", loggedOut: "तुम्ही लॉगआउट झालात.", welcome: "अपनाकार्टमध्ये आपले स्वागत आहे",
    heroEyebrow: "स्थानिक खरेदी, आता सोपी", heroTitle1: "तुमच्या घराला लागणारे सर्व काही,", heroTitle2: "पूर्वीपेक्षा जवळ.",
    heroText: "अपनाकार्टवर विश्वासू स्थानिक दुकाने, ताजा किराणा आणि रोजच्या गरजेच्या वस्तू शोधा.",
    pill1: "✓ स्थानिक विक्रेते", pill2: "✓ सोपी ऑर्डर", pill3: "✓ कॅश ऑन डिलिव्हरी",
    login: "लॉगिन", createAccount: "खाते तयार करा", welcomeBack: "पुन्हा स्वागत", joinUs: "अपनाकार्टमध्ये सामील व्हा",
    loginSub: "खरेदी सुरू ठेवण्यासाठी लॉगिन करा", registerSub: "सुरू करण्यासाठी खात्याचा प्रकार निवडा",
    fullName: "पूर्ण नाव", fullNamePh: "तुमचे पूर्ण नाव", mobile: "मोबाईल क्रमांक", mobilePh: "१०-अंकी मोबाईल क्रमांक",
    chooseRole: "खात्याचा प्रकार निवडा", shopName: "दुकानाचे नाव", shopNamePh: "तुमच्या दुकानाचे नाव",
    addressArea: "पत्ता / सेवा क्षेत्र", addressPh: "परिसर, शहर", email: "ईमेल पत्ता", password: "पासवर्ड", passwordPh: "किमान ८ अक्षरे",
    pleaseWait: "कृपया थांबा", authFine: "अॅडमिन खाती प्लॅटफॉर्म मालकाकडून सुरक्षितपणे तयार केली जातात. विक्रेते आणि डिलिव्हरी खात्यांना अॅडमिनची मंजुरी आवश्यक आहे.",
    customer: "ग्राहक", customerDesc: "किराणा खरेदी करा आणि ऑर्डर ट्रॅक करा",
    vendor: "विक्रेता", vendorDesc: "तुमचे दुकान नोंदवा आणि वस्तू विका",
    delivery: "डिलिव्हरी पार्टनर", deliveryDesc: "स्थानिक ग्राहकांच्या ऑर्डर पोहोचवा", admin: "अॅडमिन",
    yourSpace: "तुमची अपनाकार्ट जागा", hello: "नमस्कार", signedInAs: "तुम्ही यानुसार साइन इन आहात:", accountActive: "खाते सक्रिय", approvalPending: "मंजुरी प्रलंबित",
    shopGroceries: "किराणा खरेदी करा", orderNow: "आता ऑर्डर करा", localVendor: "स्थानिक विक्रेता", myOrders: "माझ्या ऑर्डर", noOrders: "अजून ऑर्डर नाहीत.",
    noProducts: "अजून वस्तू उपलब्ध नाहीत.",
    vendorApproval: "विक्रेता मंजुरी प्रक्रियेत", vendorApprovalText: "तुमचे दुकान खाते अॅडमिनच्या पडताळणीची वाट पाहत आहे. मंजुरीनंतर तुम्ही वस्तू जोडू शकता.",
    addProduct: "वस्तू जोडा", productName: "वस्तूचे नाव", description: "वर्णन", category: "वर्ग", price: "किंमत (₹)", stock: "साठा",
    productImage: "वस्तूचे चित्र (JPG, PNG, WEBP; कमाल ५ MB)", publish: "वस्तू प्रकाशित करा", productAdded: "वस्तू यशस्वीरित्या जोडली", vendorOrders: "विक्रेत्याच्या ऑर्डर",
    deliveryTasks: "डिलिव्हरी कामे", adminCentre: "अॅडमिन नियंत्रण केंद्र", users: "वापरकर्ते", pendingApprovals: "प्रलंबित मंजुरी", activeProducts: "सक्रिय वस्तू", orders: "ऑर्डर",
    pendingTitle: "प्रलंबित विक्रेता / डिलिव्हरी मंजुरी", noPending: "कोणतीही प्रलंबित खाती नाहीत.", approve: "मंजूर करा", reject: "नाकारा", allOrders: "सर्व ऑर्डर",
    order: "ऑर्डर", customerWord: "ग्राहक",
    cat_Groceries: "किराणा", cat_Fruits: "फळे", cat_Vegetables: "भाज्या", cat_Dairy: "दुग्धजन्य पदार्थ", cat_Bakery: "बेकरी", cat_Snacks: "स्नॅक्स", cat_Beverages: "पेये", cat_Household: "घरगुती वस्तू",
    st_placed: "दिलेली", st_accepted: "स्वीकारली", st_packed: "पॅक केली", st_out_for_delivery: "डिलिव्हरीसाठी निघाली", st_delivered: "पोहोचवली", st_cancelled: "रद्द",
    checkout: "चेकआउट", qty: "प्रमाण", deliveryAddress: "डिलिव्हरीचा पत्ता", deliveryAddressPh: "घर क्र., रस्ता, परिसर, शहर, पिन",
    paymentMethod: "पेमेंट पद्धत", cod: "कॅश ऑन डिलिव्हरी (COD)", codNote: "ऑर्डर पोहोचल्यावर डिलिव्हरी पार्टनरला रोख रक्कम द्या. ऑनलाइन पेमेंट उपलब्ध नाही.",
    orderTotal: "एकूण देय रक्कम", placeOrderCod: "ऑर्डर द्या (डिलिव्हरीवर पैसे द्या)", cancel: "रद्द करा",
    orderPlaced: "ऑर्डर दिली. कृपया डिलिव्हरीसाठी रोख रक्कम तयार ठेवा.",
    payment: "पेमेंट", payCod: "कॅश ऑन डिलिव्हरी", payPending: "रोख रक्कम घ्यायची आहे", payPaid: "रोख रक्कम मिळाली",
    language: "भाषा",
    "Name, email and password are required": "नाव, ईमेल आणि पासवर्ड आवश्यक आहेत",
    "Password must be at least 8 characters": "पासवर्ड किमान ८ अक्षरांचा असावा",
    "Invalid public account role": "खात्याचा प्रकार अवैध आहे",
    "Email is already registered": "हा ईमेल आधीच नोंदणीकृत आहे",
    "Could not create account": "खाते तयार करता आले नाही",
    "Invalid email or password": "ईमेल किंवा पासवर्ड चुकीचा आहे",
    "Account is disabled": "खाते बंद केले आहे",
    "Please log in": "कृपया लॉगिन करा",
    "Account unavailable": "खाते उपलब्ध नाही",
    "Invalid or expired session": "सत्र अवैध किंवा कालबाह्य झाले आहे",
    "You do not have permission": "तुम्हाला परवानगी नाही",
    "Your account is waiting for admin approval": "तुमचे खाते अॅडमिनच्या मंजुरीची वाट पाहत आहे",
    "Approval candidate not found": "खाते सापडले नाही",
    "Name, category and price are required": "नाव, वर्ग आणि किंमत आवश्यक आहेत",
    "Product not found": "वस्तू सापडली नाही", "Not your product": "ही तुमची वस्तू नाही", "Product removed": "वस्तू काढली",
    "Cart items and delivery address are required": "वस्तू आणि डिलिव्हरीचा पत्ता आवश्यक आहे",
    "A product is unavailable": "एक वस्तू उपलब्ध नाही",
    "Only Cash on Delivery is available": "फक्त कॅश ऑन डिलिव्हरी उपलब्ध आहे",
    "Order not found": "ऑर्डर सापडली नाही", "Not your order": "ही तुमची ऑर्डर नाही", "Invalid status": "स्थिती अवैध आहे",
    "Invalid delivery update": "डिलिव्हरी अपडेट अवैध आहे", "Assigned to another partner": "दुसऱ्या पार्टनरकडे सोपवली आहे",
    "Order is already closed": "ही ऑर्डर आधीच बंद झाली आहे",
    insufficientStock: "साठा अपुरा आहे:", somethingWrong: "काहीतरी चुकले"
  },
  hi: {
    tagline: "अपना बाज़ार, अपनी कार्ट", brandSub: "आपकी पड़ोस की दुकान",
    logout: "लॉगआउट", loggedOut: "आप लॉगआउट हो गए हैं।", welcome: "अपनाकार्ट में आपका स्वागत है",
    heroEyebrow: "स्थानीय खरीदारी, अब आसान", heroTitle1: "आपके घर की हर ज़रूरत,", heroTitle2: "पहले से ज़्यादा करीब।",
    heroText: "अपनाकार्ट पर भरोसेमंद पड़ोस की दुकानें, ताज़ा किराना और रोज़मर्रा का सामान खोजें।",
    pill1: "✓ स्थानीय विक्रेता", pill2: "✓ आसान ऑर्डर", pill3: "✓ कैश ऑन डिलीवरी",
    login: "लॉगिन", createAccount: "खाता बनाएँ", welcomeBack: "वापसी पर स्वागत है", joinUs: "अपनाकार्ट से जुड़ें",
    loginSub: "खरीदारी जारी रखने के लिए लॉगिन करें", registerSub: "शुरू करने के लिए खाते का प्रकार चुनें",
    fullName: "पूरा नाम", fullNamePh: "आपका पूरा नाम", mobile: "मोबाइल नंबर", mobilePh: "10 अंकों का मोबाइल नंबर",
    chooseRole: "खाते का प्रकार चुनें", shopName: "दुकान का नाम", shopNamePh: "आपकी दुकान का नाम",
    addressArea: "पता / सेवा क्षेत्र", addressPh: "इलाका, शहर", email: "ईमेल पता", password: "पासवर्ड", passwordPh: "कम से कम 8 अक्षर",
    pleaseWait: "कृपया प्रतीक्षा करें", authFine: "एडमिन खाते प्लेटफ़ॉर्म मालिक द्वारा सुरक्षित रूप से बनाए जाते हैं। विक्रेता और डिलीवरी खातों के लिए एडमिन की मंज़ूरी ज़रूरी है।",
    customer: "ग्राहक", customerDesc: "किराना खरीदें और ऑर्डर ट्रैक करें",
    vendor: "विक्रेता", vendorDesc: "अपनी दुकान पंजीकृत करें और सामान बेचें",
    delivery: "डिलीवरी पार्टनर", deliveryDesc: "स्थानीय ग्राहकों के ऑर्डर पहुँचाएँ", admin: "एडमिन",
    yourSpace: "आपकी अपनाकार्ट", hello: "नमस्ते", signedInAs: "आप इस रूप में साइन इन हैं:", accountActive: "खाता सक्रिय", approvalPending: "मंज़ूरी लंबित",
    shopGroceries: "किराना खरीदें", orderNow: "अभी ऑर्डर करें", localVendor: "स्थानीय विक्रेता", myOrders: "मेरे ऑर्डर", noOrders: "अभी तक कोई ऑर्डर नहीं।",
    noProducts: "अभी कोई उत्पाद उपलब्ध नहीं है।",
    vendorApproval: "विक्रेता मंज़ूरी प्रक्रिया में", vendorApprovalText: "आपका दुकान खाता एडमिन के सत्यापन की प्रतीक्षा में है। मंज़ूरी के बाद आप उत्पाद जोड़ सकते हैं।",
    addProduct: "उत्पाद जोड़ें", productName: "उत्पाद का नाम", description: "विवरण", category: "श्रेणी", price: "कीमत (₹)", stock: "स्टॉक",
    productImage: "उत्पाद की तस्वीर (JPG, PNG, WEBP; अधिकतम 5 MB)", publish: "उत्पाद प्रकाशित करें", productAdded: "उत्पाद सफलतापूर्वक जोड़ा गया", vendorOrders: "विक्रेता के ऑर्डर",
    deliveryTasks: "डिलीवरी कार्य", adminCentre: "एडमिन नियंत्रण केंद्र", users: "उपयोगकर्ता", pendingApprovals: "लंबित मंज़ूरियाँ", activeProducts: "सक्रिय उत्पाद", orders: "ऑर्डर",
    pendingTitle: "लंबित विक्रेता / डिलीवरी मंज़ूरियाँ", noPending: "कोई लंबित खाता नहीं।", approve: "मंज़ूर करें", reject: "अस्वीकार करें", allOrders: "सभी ऑर्डर",
    order: "ऑर्डर", customerWord: "ग्राहक",
    cat_Groceries: "किराना", cat_Fruits: "फल", cat_Vegetables: "सब्ज़ियाँ", cat_Dairy: "डेयरी", cat_Bakery: "बेकरी", cat_Snacks: "नाश्ता", cat_Beverages: "पेय पदार्थ", cat_Household: "घरेलू सामान",
    st_placed: "दिया गया", st_accepted: "स्वीकार किया", st_packed: "पैक किया", st_out_for_delivery: "डिलीवरी के लिए निकला", st_delivered: "पहुँचा दिया", st_cancelled: "रद्द",
    checkout: "चेकआउट", qty: "मात्रा", deliveryAddress: "डिलीवरी का पता", deliveryAddressPh: "मकान नं., गली, इलाका, शहर, पिन",
    paymentMethod: "भुगतान का तरीका", cod: "कैश ऑन डिलीवरी (COD)", codNote: "ऑर्डर पहुँचने पर डिलीवरी पार्टनर को नकद भुगतान करें। ऑनलाइन भुगतान उपलब्ध नहीं है।",
    orderTotal: "कुल देय राशि", placeOrderCod: "ऑर्डर करें (डिलीवरी पर भुगतान)", cancel: "रद्द करें",
    orderPlaced: "ऑर्डर हो गया। कृपया डिलीवरी के लिए नकद तैयार रखें।",
    payment: "भुगतान", payCod: "कैश ऑन डिलीवरी", payPending: "नकद लेना बाकी है", payPaid: "नकद प्राप्त हुआ",
    language: "भाषा",
    "Name, email and password are required": "नाम, ईमेल और पासवर्ड ज़रूरी हैं",
    "Password must be at least 8 characters": "पासवर्ड कम से कम 8 अक्षरों का होना चाहिए",
    "Invalid public account role": "खाते का प्रकार अमान्य है",
    "Email is already registered": "यह ईमेल पहले से पंजीकृत है",
    "Could not create account": "खाता नहीं बन सका",
    "Invalid email or password": "ईमेल या पासवर्ड गलत है",
    "Account is disabled": "खाता बंद है",
    "Please log in": "कृपया लॉगिन करें",
    "Account unavailable": "खाता उपलब्ध नहीं है",
    "Invalid or expired session": "सत्र अमान्य या समाप्त हो गया है",
    "You do not have permission": "आपको अनुमति नहीं है",
    "Your account is waiting for admin approval": "आपका खाता एडमिन की मंज़ूरी की प्रतीक्षा में है",
    "Approval candidate not found": "खाता नहीं मिला",
    "Name, category and price are required": "नाम, श्रेणी और कीमत ज़रूरी हैं",
    "Product not found": "उत्पाद नहीं मिला", "Not your product": "यह आपका उत्पाद नहीं है", "Product removed": "उत्पाद हटा दिया गया",
    "Cart items and delivery address are required": "सामान और डिलीवरी का पता ज़रूरी है",
    "A product is unavailable": "एक उत्पाद उपलब्ध नहीं है",
    "Only Cash on Delivery is available": "केवल कैश ऑन डिलीवरी उपलब्ध है",
    "Order not found": "ऑर्डर नहीं मिला", "Not your order": "यह आपका ऑर्डर नहीं है", "Invalid status": "स्थिति अमान्य है",
    "Invalid delivery update": "डिलीवरी अपडेट अमान्य है", "Assigned to another partner": "दूसरे पार्टनर को सौंपा गया है",
    "Order is already closed": "यह ऑर्डर पहले ही बंद हो चुका है",
    insufficientStock: "स्टॉक अपर्याप्त है:", somethingWrong: "कुछ गलत हो गया"
  }
};

for (const code of Object.keys(T)) T[code] = { ...T[code], ...EXTRA[code], ...FEATURES[code], ...VENDOR_STRINGS[code], ...OFFERS[code], ...ENGAGE[code], ...DELIVERY[code], ...BATCH[code], ...ROUTE[code], ...PREP[code], ...UNITS[code], ...DEALS[code], ...LOYALTY[code], ...PARTNER[code], ...DM[code], ...TRACK[code], ...AVAIL[code], ...OTP[code], ...SHELL[code], ...PICKUP[code], ...NAMES[code], ...RECEIPT[code], ...INSTALL[code], ...CHECKOUT[code], ...COMPARE[code], ...FRESH[code], ...SUBCAT[code], ...BANNER[code], ...HELP[code], ...VENDORX[code], ...SEARCHLINKS[code], ...FOOTER[code], ...FOOTERADMIN[code], ...SITEFOOTERADMIN[code], ...ADS[code], ...AREASTOCK[code], ...RETURNS[code], ...BATCHES[code], ...CHAT[code], ...VOICE[code], ...PROFIT[code], ...ISSUES[code], ...COMMISSION[code], ...FRAUD[code] };

const Ctx = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem("gd_lang");
    return LANGUAGES.some(l => l.code === saved) ? saved : "en";
  });
  useEffect(() => {
    localStorage.setItem("gd_lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);
  // t("key") or t("key", { n: 3 }) for strings with {n}-style placeholders
  const t = (key, vars) => {
    let str = T[lang][key] ?? T.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) str = str.replaceAll(`{${k}}`, v);
    return str;
  };
  const locale = { en: "en-IN", mr: "mr-IN", hi: "hi-IN" }[lang];
  // Translate a message that came from the API (falls back to the original text)
  const tr = msg => {
    if (!msg) return "";
    if (T[lang][msg]) return T[lang][msg];
    const m = /^Insufficient stock for (.+)$/.exec(msg);
    if (m) return `${t("insufficientStock")} ${m[1]}`;
    // Coupon messages that carry an amount or a shop name
    const min = /^Minimum order of ₹([\d.]+)( from this shop)? required for this coupon$/.exec(msg);
    if (min) return t(min[2] ? "couponMinShopMsg" : "couponMinMsg", { n: min[1] });
    const only = /^This coupon is only valid on products from (.+)$/.exec(msg);
    if (only) return t("couponOnlyShopMsg", { shop: only[1] });
    return msg;
  };
  return createElement(Ctx.Provider, { value: { lang, setLang, t, tr, locale } }, children);
}

export const useLang = () => useContext(Ctx);
