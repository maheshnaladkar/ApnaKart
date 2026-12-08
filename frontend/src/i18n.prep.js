// Strings for the order preparation timer. English sentences are API messages.
export const PREP = {
  en: {
    prepStep_accepted: "Accepted", prepStep_preparing: "Preparing", prepStep_packed: "Packed", prepStep_ready: "Ready for pickup",
    prepSt_accepted: "Waiting for the shop to start", prepSt_preparing: "Being prepared", prepSt_packed: "Packed, almost ready", prepSt_ready: "Ready for pickup",
    prepTitle: "Preparation", prepHowLong: "Time needed", prepMinutesN: "{n} min", prepStart: "Start preparing", prepMarkPacked: "Mark packed", prepMarkReady: "Ready for pickup", prepSkip: "Skip the timer, mark ready",
    prepLeft: "{time} left", prepOverdue: "{time} over the promised time", prepElapsed: "Started {time} ago", prepTook: "Prepared in {n} min", prepWaiting: "Waiting for the other shops to confirm", prepOthersPending: "{n} of {total} shops ready",
    prepReadyBy: "ready by {time}", prepLate: "Taking a little longer than promised", prepShopsReady: "{n} of {total} shops ready",
    prepStatsTitle: "Your preparation time (last {days} days)", prepStatsAvg: "Average {n} min", prepStatsOnTime: "{n}% ready within the promised time", prepStatsWait: "{n} min average wait before starting", prepStatsCount: "{n} orders timed", prepStatsNone: "Use the timer on your orders and your average preparation time shows up here.",
    shopPrepMinutes: "Usual preparation time (minutes)", shopPrepHint: "Suggested when you start preparing an order. You can change it for each order.",
    "Preparation updated": "Preparation updated", "Order is ready for pickup": "Order is ready for pickup", "This step is already done": "This step is already done",
    "Do the steps in order: preparing, packed, ready for pickup": "Do the steps in order: preparing, packed, ready for pickup", "Invalid preparation step": "Invalid preparation step",
    "Preparation starts once every shop has confirmed the order": "Preparation starts once every shop has confirmed the order", "This order is already packed": "This order is already packed",
    "Preparation time must be between 1 and 240 minutes": "Preparation time must be between 1 and 240 minutes"
  },
  mr: {
    prepStep_accepted: "स्वीकारले", prepStep_preparing: "तयार होत आहे", prepStep_packed: "पॅक झाले", prepStep_ready: "पिकअपसाठी तयार",
    prepSt_accepted: "दुकानाने सुरू करण्याची प्रतीक्षा", prepSt_preparing: "तयार होत आहे", prepSt_packed: "पॅक झाले, जवळजवळ तयार", prepSt_ready: "पिकअपसाठी तयार",
    prepTitle: "तयारी", prepHowLong: "लागणारा वेळ", prepMinutesN: "{n} मिनिटे", prepStart: "तयारी सुरू करा", prepMarkPacked: "पॅक झाले", prepMarkReady: "पिकअपसाठी तयार", prepSkip: "टायमर वगळा, तयार म्हणून नोंदवा",
    prepLeft: "{time} बाकी", prepOverdue: "ठरलेल्या वेळेपेक्षा {time} जास्त", prepElapsed: "{time} पूर्वी सुरू केले", prepTook: "{n} मिनिटांत तयार केले", prepWaiting: "इतर दुकानांच्या स्वीकाराची प्रतीक्षा", prepOthersPending: "{total} पैकी {n} दुकाने तयार",
    prepReadyBy: "{time} पर्यंत तयार", prepLate: "ठरलेल्यापेक्षा थोडा जास्त वेळ लागत आहे", prepShopsReady: "{total} पैकी {n} दुकाने तयार",
    prepStatsTitle: "तुमचा तयारीचा वेळ (गेले {days} दिवस)", prepStatsAvg: "सरासरी {n} मिनिटे", prepStatsOnTime: "{n}% ऑर्डर ठरलेल्या वेळेत तयार", prepStatsWait: "सुरू करण्याआधी सरासरी {n} मिनिटे प्रतीक्षा", prepStatsCount: "{n} ऑर्डरची वेळ नोंदली", prepStatsNone: "ऑर्डरवर टायमर वापरा, तुमचा सरासरी तयारीचा वेळ इथे दिसेल.",
    shopPrepMinutes: "नेहमीचा तयारीचा वेळ (मिनिटे)", shopPrepHint: "ऑर्डरची तयारी सुरू करताना सुचवला जातो. प्रत्येक ऑर्डरसाठी बदलता येतो.",
    "Preparation updated": "तयारी अपडेट केली", "Order is ready for pickup": "ऑर्डर पिकअपसाठी तयार आहे", "This step is already done": "ही पायरी आधीच झाली आहे",
    "Do the steps in order: preparing, packed, ready for pickup": "पायऱ्या क्रमाने करा: तयारी, पॅक, पिकअपसाठी तयार", "Invalid preparation step": "चुकीची तयारीची पायरी",
    "Preparation starts once every shop has confirmed the order": "सर्व दुकानांनी ऑर्डर कन्फर्म केल्यावर तयारी सुरू होते", "This order is already packed": "ही ऑर्डर आधीच पॅक झाली आहे",
    "Preparation time must be between 1 and 240 minutes": "तयारीचा वेळ 1 ते 240 मिनिटांच्या दरम्यान असावा"
  },
  hi: {
    prepStep_accepted: "स्वीकार किया", prepStep_preparing: "तैयार हो रहा है", prepStep_packed: "पैक हो गया", prepStep_ready: "पिकअप के लिए तैयार",
    prepSt_accepted: "दुकान के शुरू करने की प्रतीक्षा", prepSt_preparing: "तैयार हो रहा है", prepSt_packed: "पैक हो गया, लगभग तैयार", prepSt_ready: "पिकअप के लिए तैयार",
    prepTitle: "तैयारी", prepHowLong: "लगने वाला समय", prepMinutesN: "{n} मिनट", prepStart: "तैयारी शुरू करें", prepMarkPacked: "पैक हो गया", prepMarkReady: "पिकअप के लिए तैयार", prepSkip: "टाइमर छोड़ें, तैयार दर्ज करें",
    prepLeft: "{time} बाकी", prepOverdue: "तय समय से {time} ज़्यादा", prepElapsed: "{time} पहले शुरू किया", prepTook: "{n} मिनट में तैयार किया", prepWaiting: "दूसरी दुकानों की पुष्टि की प्रतीक्षा", prepOthersPending: "{total} में से {n} दुकानें तैयार",
    prepReadyBy: "{time} तक तैयार", prepLate: "तय समय से थोड़ा ज़्यादा समय लग रहा है", prepShopsReady: "{total} में से {n} दुकानें तैयार",
    prepStatsTitle: "आपका तैयारी का समय (पिछले {days} दिन)", prepStatsAvg: "औसत {n} मिनट", prepStatsOnTime: "{n}% ऑर्डर तय समय में तैयार", prepStatsWait: "शुरू करने से पहले औसतन {n} मिनट प्रतीक्षा", prepStatsCount: "{n} ऑर्डर का समय दर्ज", prepStatsNone: "ऑर्डर पर टाइमर इस्तेमाल करें, आपका औसत तैयारी समय यहाँ दिखेगा।",
    shopPrepMinutes: "सामान्य तैयारी का समय (मिनट)", shopPrepHint: "ऑर्डर की तैयारी शुरू करते समय सुझाया जाता है। हर ऑर्डर के लिए बदल सकते हैं।",
    "Preparation updated": "तैयारी अपडेट की गई", "Order is ready for pickup": "ऑर्डर पिकअप के लिए तैयार है", "This step is already done": "यह चरण पहले ही हो चुका है",
    "Do the steps in order: preparing, packed, ready for pickup": "चरण क्रम से करें: तैयारी, पैक, पिकअप के लिए तैयार", "Invalid preparation step": "गलत तैयारी चरण",
    "Preparation starts once every shop has confirmed the order": "सभी दुकानों के ऑर्डर कन्फ़र्म करने के बाद तैयारी शुरू होती है", "This order is already packed": "यह ऑर्डर पहले ही पैक हो चुका है",
    "Preparation time must be between 1 and 240 minutes": "तैयारी का समय 1 से 240 मिनट के बीच होना चाहिए"
  }
};
