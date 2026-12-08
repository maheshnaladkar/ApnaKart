// Strings for delivery slots and delivery charges. English sentences are API messages.
export const DELIVERY = {
  en: {
    alertLevel: "Alert me when stock is at or below", alertLevelHint: "You get a notification when an order takes an item down to this level, and when it runs out.", "Low-stock level saved": "Low-stock level saved", "Enter a whole number between 0 and 1000": "Enter a whole number between 0 and 1000",
    deliveryFee: "Delivery fee", freeDelivery: "FREE", addForFree: "Add ₹{n} more for free delivery", slotTitle: "Choose delivery slot", slotNone: "No delivery slots available right now.",
    slotChoose: "Please choose a delivery slot", slotFull: "Full", today: "Today", tomorrow: "Tomorrow", slotLine: "Delivery slot",
    adminTabDelivery: "Delivery", deliverySettings: "Delivery fees & slots", deliverySettingsHint: "Delivery is free when the items total reaches the free-delivery amount (before coupons). Otherwise customers pay the base fee plus the extra-shop fee for every additional shop in the cart.",
    setBaseFee: "Base delivery fee (₹)", setExtraShop: "Extra fee per additional shop (₹)", setFreeAbove: "Free delivery above (₹, 0 = never free)", setCapacity: "Max orders per slot (0 = unlimited)", setLead: "Slot booking lead time (minutes)", saveSettings: "Save settings",
    "Please choose a delivery slot": "Please choose a delivery slot", "This delivery slot is full. Please choose another.": "This delivery slot is full. Please choose another.",
    "Delivery settings saved": "Delivery settings saved", "Enter valid amounts (0 or more)": "Enter valid amounts (0 or more)"
  },
  mr: {
    alertLevel: "स्टॉक इतका किंवा कमी झाल्यावर कळवा", alertLevelHint: "ऑर्डरमुळे वस्तू या पातळीपर्यंत आल्यावर आणि संपल्यावर तुम्हाला सूचना मिळेल.", "Low-stock level saved": "कमी स्टॉक पातळी जतन झाली", "Enter a whole number between 0 and 1000": "० ते १००० मधील पूर्ण संख्या टाका",
    deliveryFee: "डिलिव्हरी शुल्क", freeDelivery: "मोफत", addForFree: "मोफत डिलिव्हरीसाठी आणखी ₹{n} ची खरेदी करा", slotTitle: "डिलिव्हरीची वेळ निवडा", slotNone: "सध्या डिलिव्हरी वेळ उपलब्ध नाही.",
    slotChoose: "कृपया डिलिव्हरीची वेळ निवडा", slotFull: "भरले", today: "आज", tomorrow: "उद्या", slotLine: "डिलिव्हरी वेळ",
    adminTabDelivery: "डिलिव्हरी", deliverySettings: "डिलिव्हरी शुल्क आणि वेळा", deliverySettingsHint: "वस्तूंची रक्कम (कूपनपूर्वी) मोफत-डिलिव्हरी रकमेपर्यंत पोहोचली की डिलिव्हरी मोफत असते. अन्यथा ग्राहक मूळ शुल्क आणि कार्टमधील प्रत्येक अतिरिक्त दुकानासाठी जादा शुल्क भरतात.",
    setBaseFee: "मूळ डिलिव्हरी शुल्क (₹)", setExtraShop: "प्रत्येक अतिरिक्त दुकानाचे शुल्क (₹)", setFreeAbove: "या रकमेनंतर मोफत डिलिव्हरी (₹, 0 = कधीच नाही)", setCapacity: "प्रति वेळ जास्तीत जास्त ऑर्डर (0 = अमर्याद)", setLead: "वेळ बुकिंगसाठी आधीचा कालावधी (मिनिटे)", saveSettings: "सेटिंग्ज जतन करा",
    "Please choose a delivery slot": "कृपया डिलिव्हरीची वेळ निवडा", "This delivery slot is full. Please choose another.": "ही डिलिव्हरी वेळ भरली आहे. कृपया दुसरी निवडा.",
    "Delivery settings saved": "डिलिव्हरी सेटिंग्ज जतन झाली", "Enter valid amounts (0 or more)": "योग्य रक्कम टाका (0 किंवा जास्त)"
  },
  hi: {
    alertLevel: "स्टॉक इतना या कम होने पर बताएँ", alertLevelHint: "ऑर्डर से कोई सामान इस स्तर तक पहुँचने पर और खत्म होने पर आपको सूचना मिलेगी।", "Low-stock level saved": "कम स्टॉक स्तर सहेजा गया", "Enter a whole number between 0 and 1000": "0 से 1000 के बीच पूरी संख्या दर्ज करें",
    deliveryFee: "डिलीवरी शुल्क", freeDelivery: "मुफ़्त", addForFree: "मुफ़्त डिलीवरी के लिए ₹{n} और जोड़ें", slotTitle: "डिलीवरी का समय चुनें", slotNone: "अभी कोई डिलीवरी समय उपलब्ध नहीं है।",
    slotChoose: "कृपया डिलीवरी का समय चुनें", slotFull: "भरा हुआ", today: "आज", tomorrow: "कल", slotLine: "डिलीवरी समय",
    adminTabDelivery: "डिलीवरी", deliverySettings: "डिलीवरी शुल्क और समय", deliverySettingsHint: "सामान की कुल रकम (कूपन से पहले) मुफ़्त-डिलीवरी रकम तक पहुँचने पर डिलीवरी मुफ़्त होती है। नहीं तो ग्राहक बेस शुल्क और कार्ट की हर अतिरिक्त दुकान का अतिरिक्त शुल्क देते हैं।",
    setBaseFee: "बेस डिलीवरी शुल्क (₹)", setExtraShop: "हर अतिरिक्त दुकान का शुल्क (₹)", setFreeAbove: "इससे ऊपर मुफ़्त डिलीवरी (₹, 0 = कभी नहीं)", setCapacity: "प्रति समय अधिकतम ऑर्डर (0 = असीमित)", setLead: "समय बुकिंग से पहले का अंतराल (मिनट)", saveSettings: "सेटिंग्स सहेजें",
    "Please choose a delivery slot": "कृपया डिलीवरी का समय चुनें", "This delivery slot is full. Please choose another.": "यह डिलीवरी समय भर गया है। कृपया दूसरा चुनें।",
    "Delivery settings saved": "डिलीवरी सेटिंग्स सहेजी गईं", "Enter valid amounts (0 or more)": "सही रकम दर्ज करें (0 या अधिक)"
  }
};
