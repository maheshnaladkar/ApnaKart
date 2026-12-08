// Strings for route optimization (suggested order of stops for a partner with several deliveries). English sentences are API messages.
export const ROUTE = {
  en: {
    routeTitle: "Suggested route", routeRefresh: "Refresh route", routeSummary: "{n} stops · about {km} km · around {min} min", routeSaved: "About {km} km shorter than doing the orders one by one.",
    routeFromYou: "Planned from your current position.", routeFromFirst: "Planned from the first stop. Keep location sharing on for a plan that starts from where you are.",
    routePickup: "Pick up", routeDrop: "Deliver", routeEta: "by {time}", routeLeg: "{n} km", routeLate: "May miss the slot by {n} min", routeSlotEnd: "slot ends {time}",
    routeUnpinned: "No map pin (do these by address)", routeNoShopPin: "Shop has not pinned its location", routeNoDropPin: "Customer did not pin the address",
    routeOpenMaps: "Open full route in Maps", routeNotReady: "{n} accepted order(s) are still being packed and are not in this route yet.", routeApprox: "Distances and times are estimates (straight line scaled for roads, city speed).",
    shopPinTitle: "Shop location on the map", shopPinHint: "Optional. Stand in your shop and tap the button: delivery partners get a shorter route that includes your shop.",
    "Invalid shop location": "Invalid shop location"
  },
  mr: {
    routeTitle: "सुचवलेला मार्ग", routeRefresh: "मार्ग रिफ्रेश करा", routeSummary: "{n} थांबे · सुमारे {km} किमी · साधारण {min} मिनिटे", routeSaved: "ऑर्डर एक-एक करून देण्यापेक्षा सुमारे {km} किमी कमी.",
    routeFromYou: "तुमच्या सध्याच्या ठिकाणापासून आखलेला मार्ग.", routeFromFirst: "पहिल्या थांब्यापासून आखलेला मार्ग. तुम्ही जिथे आहात तिथून मार्ग हवा असेल तर लोकेशन शेअरिंग चालू ठेवा.",
    routePickup: "घ्यायचे", routeDrop: "पोहोचवा", routeEta: "{time} पर्यंत", routeLeg: "{n} किमी", routeLate: "वेळ {n} मिनिटांनी चुकू शकते", routeSlotEnd: "वेळ {time} ला संपते",
    routeUnpinned: "नकाशा पिन नाही (पत्त्यावरून करा)", routeNoShopPin: "दुकानाने ठिकाण पिन केलेले नाही", routeNoDropPin: "ग्राहकाने पत्ता पिन केलेला नाही",
    routeOpenMaps: "पूर्ण मार्ग Maps मध्ये उघडा", routeNotReady: "{n} स्वीकारलेल्या ऑर्डर अजून पॅक होत आहेत, त्या या मार्गात नाहीत.", routeApprox: "अंतर आणि वेळ अंदाजे आहेत (सरळ रेषा, रस्त्यांसाठी वाढवलेली, शहरातील वेग).",
    shopPinTitle: "नकाशावर दुकानाचे ठिकाण", shopPinHint: "ऐच्छिक. दुकानात उभे राहून बटण दाबा: डिलिव्हरी पार्टनरला तुमचे दुकान धरून लहान मार्ग मिळतो.",
    "Invalid shop location": "दुकानाचे ठिकाण चुकीचे आहे"
  },
  hi: {
    routeTitle: "सुझाया गया रूट", routeRefresh: "रूट रीफ़्रेश करें", routeSummary: "{n} स्टॉप · लगभग {km} किमी · करीब {min} मिनट", routeSaved: "ऑर्डर एक-एक करके देने से लगभग {km} किमी कम।",
    routeFromYou: "आपकी मौजूदा जगह से बनाया गया रूट।", routeFromFirst: "पहले स्टॉप से बनाया गया रूट। जहाँ आप हैं वहाँ से रूट चाहिए तो लोकेशन शेयरिंग चालू रखें।",
    routePickup: "उठाना है", routeDrop: "पहुँचाएँ", routeEta: "{time} तक", routeLeg: "{n} किमी", routeLate: "समय {n} मिनट से छूट सकता है", routeSlotEnd: "समय {time} पर खत्म",
    routeUnpinned: "मैप पिन नहीं (पते से करें)", routeNoShopPin: "दुकान ने जगह पिन नहीं की", routeNoDropPin: "ग्राहक ने पता पिन नहीं किया",
    routeOpenMaps: "पूरा रूट Maps में खोलें", routeNotReady: "{n} स्वीकार किए गए ऑर्डर अभी पैक हो रहे हैं, वे इस रूट में नहीं हैं।", routeApprox: "दूरी और समय अनुमानित हैं (सीधी रेखा, सड़कों के लिए बढ़ाई गई, शहर की गति)।",
    shopPinTitle: "मैप पर दुकान की जगह", shopPinHint: "वैकल्पिक। दुकान में खड़े होकर बटन दबाएँ: डिलीवरी पार्टनर को आपकी दुकान शामिल करके छोटा रूट मिलता है।",
    "Invalid shop location": "दुकान की जगह गलत है"
  }
};
