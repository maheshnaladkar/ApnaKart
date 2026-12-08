// Strings for OTP delivery verification, delivery confirmation and delivery history. English sentences double as API messages.
export const OTP = {
  en: {
    verifyOtp: "Verify OTP", otpAttemptsLeft: "{n} attempts left.", otpLockedPartner: "Too many wrong attempts. Ask the customer to request the code again or contact support: Admin can reset the OTP.",
    otpLockedCustomer: "Too many wrong codes were entered. Support can send you a new OTP.", resendOtp: "Send the OTP again", resetOtp: "Reset OTP", otpLockedTag: "locked", resetOtpConfirm: "Create a new OTP and send it to the customer?",
    deliveryConfirmed: "Delivery confirmed", confDelivered: "Delivered on {when}", confBy: "Delivered by {name}", confOtpOk: "Customer OTP verified", confOtpNo: "OTP not recorded (older order)",
    confNearPin: "{n} m from the delivery pin",
    partnerTabHistory: "History", deliveryHistory: "Delivery history", allPartners: "All partners", historySearch: "Order no., address or customer",
    range_today: "Today", range_7d: "7 days", range_30d: "30 days", range_all: "All",
    histCount: "Deliveries", histCash: "Cash collected", histEarnings: "Earnings", histMinutes: "{n} min trip", histItems: "{n} items", histYouEarned: "You earned ₹{n}",
    histShowing: "Showing the latest {shown} of {n} deliveries.", noHistory: "No deliveries in this period.",
    "OTP verified. You can complete the delivery now.": "OTP verified. You can complete the delivery now.",
    "Wrong delivery OTP. Ask the customer for the code.": "Wrong delivery OTP. Ask the customer for the code.",
    "Too many wrong OTP attempts. Please contact support.": "Too many wrong OTP attempts. Please contact support.",
    "Confirm the pickup before verifying the OTP": "Confirm the pickup before verifying the OTP",
    "We have sent you the OTP again": "We have sent you the OTP again", "The OTP is only available while the order is active": "The OTP is only available while the order is active",
    "Please wait a minute before asking for the OTP again": "Please wait a minute before asking for the OTP again", "You have reached the limit for sending the OTP again": "You have reached the limit for sending the OTP again",
    "OTP reset. The customer has been sent a new code.": "OTP reset. The customer has been sent a new code."
  },
  mr: {
    verifyOtp: "OTP तपासा", otpAttemptsLeft: "{n} प्रयत्न बाकी.", otpLockedPartner: "खूप चुकीचे प्रयत्न झाले. ग्राहकाला कोड पुन्हा मागवायला सांगा किंवा सपोर्टशी संपर्क करा: अ‍ॅडमिन OTP रीसेट करू शकतो.",
    otpLockedCustomer: "खूप चुकीचे कोड टाकले गेले. सपोर्ट तुम्हाला नवीन OTP पाठवू शकतो.", resendOtp: "OTP पुन्हा पाठवा", resetOtp: "OTP रीसेट करा", otpLockedTag: "लॉक", resetOtpConfirm: "नवीन OTP तयार करून ग्राहकाला पाठवायचा?",
    deliveryConfirmed: "डिलिव्हरी निश्चित झाली", confDelivered: "{when} रोजी पोहोचवली", confBy: "{name} यांनी पोहोचवली", confOtpOk: "ग्राहकाचा OTP तपासला", confOtpNo: "OTP नोंद नाही (जुनी ऑर्डर)",
    confNearPin: "डिलिव्हरी पिनपासून {n} मी",
    partnerTabHistory: "इतिहास", deliveryHistory: "डिलिव्हरी इतिहास", allPartners: "सर्व पार्टनर", historySearch: "ऑर्डर क्र., पत्ता किंवा ग्राहक",
    range_today: "आज", range_7d: "७ दिवस", range_30d: "३० दिवस", range_all: "सर्व",
    histCount: "डिलिव्हरी", histCash: "जमा केलेली रोख", histEarnings: "कमाई", histMinutes: "{n} मिनिटांचा प्रवास", histItems: "{n} वस्तू", histYouEarned: "तुमची कमाई ₹{n}",
    histShowing: "{n} पैकी नवीनतम {shown} डिलिव्हरी दाखवत आहे.", noHistory: "या कालावधीत डिलिव्हरी नाही.",
    "OTP verified. You can complete the delivery now.": "OTP बरोबर आहे. आता डिलिव्हरी पूर्ण करू शकता.",
    "Wrong delivery OTP. Ask the customer for the code.": "डिलिव्हरी OTP चुकीचा आहे. ग्राहकाकडून कोड विचारा.",
    "Too many wrong OTP attempts. Please contact support.": "OTP चे खूप चुकीचे प्रयत्न झाले. कृपया सपोर्टशी संपर्क करा.",
    "Confirm the pickup before verifying the OTP": "OTP तपासण्यापूर्वी पिकअप निश्चित करा",
    "We have sent you the OTP again": "आम्ही तुम्हाला OTP पुन्हा पाठवला आहे", "The OTP is only available while the order is active": "OTP फक्त ऑर्डर सुरू असतानाच उपलब्ध असतो",
    "Please wait a minute before asking for the OTP again": "OTP पुन्हा मागण्यापूर्वी एक मिनिट थांबा", "You have reached the limit for sending the OTP again": "OTP पुन्हा पाठवण्याची मर्यादा संपली आहे",
    "OTP reset. The customer has been sent a new code.": "OTP रीसेट झाला. ग्राहकाला नवीन कोड पाठवला आहे."
  },
  hi: {
    verifyOtp: "OTP जाँचें", otpAttemptsLeft: "{n} प्रयास बाकी।", otpLockedPartner: "बहुत ज़्यादा गलत प्रयास हुए। ग्राहक से कोड दोबारा मँगवाएँ या सपोर्ट से संपर्क करें: एडमिन OTP रीसेट कर सकता है।",
    otpLockedCustomer: "बहुत ज़्यादा गलत कोड डाले गए। सपोर्ट आपको नया OTP भेज सकता है।", resendOtp: "OTP दोबारा भेजें", resetOtp: "OTP रीसेट करें", otpLockedTag: "लॉक", resetOtpConfirm: "नया OTP बनाकर ग्राहक को भेजें?",
    deliveryConfirmed: "डिलीवरी की पुष्टि हुई", confDelivered: "{when} को पहुँचाया गया", confBy: "{name} द्वारा पहुँचाया गया", confOtpOk: "ग्राहक का OTP जाँचा गया", confOtpNo: "OTP दर्ज नहीं (पुराना ऑर्डर)",
    confNearPin: "डिलीवरी पिन से {n} मी",
    partnerTabHistory: "इतिहास", deliveryHistory: "डिलीवरी इतिहास", allPartners: "सभी पार्टनर", historySearch: "ऑर्डर नं., पता या ग्राहक",
    range_today: "आज", range_7d: "7 दिन", range_30d: "30 दिन", range_all: "सभी",
    histCount: "डिलीवरी", histCash: "जमा की गई नकद", histEarnings: "कमाई", histMinutes: "{n} मिनट की यात्रा", histItems: "{n} सामान", histYouEarned: "आपकी कमाई ₹{n}",
    histShowing: "{n} में से नवीनतम {shown} डिलीवरी दिखा रहे हैं।", noHistory: "इस अवधि में कोई डिलीवरी नहीं।",
    "OTP verified. You can complete the delivery now.": "OTP सही है। अब डिलीवरी पूरी कर सकते हैं।",
    "Wrong delivery OTP. Ask the customer for the code.": "डिलीवरी OTP गलत है। ग्राहक से कोड पूछें।",
    "Too many wrong OTP attempts. Please contact support.": "OTP के बहुत ज़्यादा गलत प्रयास हुए। कृपया सपोर्ट से संपर्क करें।",
    "Confirm the pickup before verifying the OTP": "OTP जाँचने से पहले पिकअप की पुष्टि करें",
    "We have sent you the OTP again": "हमने आपको OTP दोबारा भेज दिया है", "The OTP is only available while the order is active": "OTP केवल ऑर्डर चालू रहने तक उपलब्ध है",
    "Please wait a minute before asking for the OTP again": "OTP दोबारा माँगने से पहले एक मिनट रुकें", "You have reached the limit for sending the OTP again": "OTP दोबारा भेजने की सीमा पूरी हो गई है",
    "OTP reset. The customer has been sent a new code.": "OTP रीसेट हुआ। ग्राहक को नया कोड भेज दिया गया है।"
  }
};
