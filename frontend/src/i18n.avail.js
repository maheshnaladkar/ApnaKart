// Strings for partner availability (online / offline, working hours, break mode). English sentences double as API messages.
export const AVAIL = {
  en: {
    avail_available: "Available", avail_offline: "Offline", avail_on_break: "On break", avail_outside_hours: "Outside working hours", avail_unverified: "Not verified",
    availHelp_available: "You are online and will get new delivery requests.", availHelp_offline: "You will not see or get new requests. Go online to start.",
    availHelp_outside_hours: "You are online, but your working hours are {start}–{end}. New requests start again in your next shift.", availHelp_unverified: "Get your documents approved to go online.",
    availBreakUntil: "Back at {time} ({n} min left). No new requests until then.", availActiveContinue: "Your {n} accepted delivery(ies) continue as normal.",
    goOnline: "Go online", goOffline: "Go offline", takeBreak: "Take a break", endBreak: "End break", minutesN: "{n} min", hoursN: "{n} h",
    workingHours: "Working hours", hoursAnytime: "any time", hoursEnable: "Only take requests during set hours", hoursStart: "From", hoursEnd: "To",
    hoursHint: "Indian time (IST). A shift that ends after midnight, like 22:00–02:00, counts for the day it started.", saveHours: "Save working hours",
    dayMon: "Mon", dayTue: "Tue", dayWed: "Wed", dayThu: "Thu", dayFri: "Fri", daySat: "Sat", daySun: "Sun",
    requestsPaused: "You are not available for new requests (offline, on break or outside working hours).",
    "You are now online": "You are now online", "You are now offline": "You are now offline", "Working hours saved": "Working hours saved",
    "Break started": "Break started", "Break ended. You can get new requests again.": "Break ended. You can get new requests again.",
    "Choose a break length": "Choose a break length", "Go online before taking a break": "Go online before taking a break",
    "Enter valid working hours": "Enter valid working hours", "Start and end time cannot be the same": "Start and end time cannot be the same", "Choose at least one working day": "Choose at least one working day",
    "You are not available for new deliveries. Go online and end your break first.": "You are not available for new deliveries. Go online and end your break first.",
    "This delivery partner is not available right now (offline, on break or outside working hours)": "This delivery partner is not available right now (offline, on break or outside working hours)"
  },
  mr: {
    avail_available: "उपलब्ध", avail_offline: "ऑफलाइन", avail_on_break: "ब्रेकवर", avail_outside_hours: "कामाच्या वेळेबाहेर", avail_unverified: "पडताळणी बाकी",
    availHelp_available: "तुम्ही ऑनलाइन आहात आणि तुम्हाला नवीन डिलिव्हरी विनंत्या मिळतील.", availHelp_offline: "तुम्हाला नवीन विनंत्या दिसणार नाहीत. सुरू करण्यासाठी ऑनलाइन व्हा.",
    availHelp_outside_hours: "तुम्ही ऑनलाइन आहात, पण तुमची कामाची वेळ {start}–{end} आहे. पुढच्या शिफ्टमध्ये नवीन विनंत्या सुरू होतील.", availHelp_unverified: "ऑनलाइन होण्यासाठी तुमची कागदपत्रे मंजूर करून घ्या.",
    availBreakUntil: "{time} वाजता परत ({n} मिनिटे बाकी). तोपर्यंत नवीन विनंत्या नाहीत.", availActiveContinue: "तुमच्या स्वीकारलेल्या {n} डिलिव्हरी नेहमीप्रमाणे सुरू राहतील.",
    goOnline: "ऑनलाइन व्हा", goOffline: "ऑफलाइन व्हा", takeBreak: "ब्रेक घ्या", endBreak: "ब्रेक संपवा", minutesN: "{n} मि.", hoursN: "{n} तास",
    workingHours: "कामाची वेळ", hoursAnytime: "कधीही", hoursEnable: "ठरलेल्या वेळेतच विनंत्या घ्या", hoursStart: "पासून", hoursEnd: "पर्यंत",
    hoursHint: "भारतीय वेळ (IST). मध्यरात्रीनंतर संपणारी शिफ्ट (उदा. 22:00–02:00) ती सुरू झालेल्या दिवसाची धरली जाते.", saveHours: "कामाची वेळ जतन करा",
    dayMon: "सोम", dayTue: "मंगळ", dayWed: "बुध", dayThu: "गुरु", dayFri: "शुक्र", daySat: "शनि", daySun: "रवि",
    requestsPaused: "तुम्ही नवीन विनंत्यांसाठी उपलब्ध नाही (ऑफलाइन, ब्रेकवर किंवा कामाच्या वेळेबाहेर).",
    "You are now online": "तुम्ही आता ऑनलाइन आहात", "You are now offline": "तुम्ही आता ऑफलाइन आहात", "Working hours saved": "कामाची वेळ जतन झाली",
    "Break started": "ब्रेक सुरू झाला", "Break ended. You can get new requests again.": "ब्रेक संपला. तुम्हाला पुन्हा नवीन विनंत्या मिळतील.",
    "Choose a break length": "ब्रेकचा कालावधी निवडा", "Go online before taking a break": "ब्रेक घेण्यापूर्वी ऑनलाइन व्हा",
    "Enter valid working hours": "योग्य कामाची वेळ टाका", "Start and end time cannot be the same": "सुरू आणि संपण्याची वेळ सारखी असू शकत नाही", "Choose at least one working day": "किमान एक कामाचा दिवस निवडा",
    "You are not available for new deliveries. Go online and end your break first.": "तुम्ही नवीन डिलिव्हरीसाठी उपलब्ध नाही. आधी ऑनलाइन व्हा आणि ब्रेक संपवा.",
    "This delivery partner is not available right now (offline, on break or outside working hours)": "हा डिलिव्हरी पार्टनर सध्या उपलब्ध नाही (ऑफलाइन, ब्रेकवर किंवा कामाच्या वेळेबाहेर)"
  },
  hi: {
    avail_available: "उपलब्ध", avail_offline: "ऑफ़लाइन", avail_on_break: "ब्रेक पर", avail_outside_hours: "काम के समय से बाहर", avail_unverified: "सत्यापन बाकी",
    availHelp_available: "आप ऑनलाइन हैं और आपको नए डिलीवरी अनुरोध मिलेंगे।", availHelp_offline: "आपको नए अनुरोध नहीं दिखेंगे। शुरू करने के लिए ऑनलाइन हों।",
    availHelp_outside_hours: "आप ऑनलाइन हैं, पर आपका काम का समय {start}–{end} है। अगली शिफ़्ट में नए अनुरोध फिर शुरू होंगे।", availHelp_unverified: "ऑनलाइन होने के लिए अपने दस्तावेज़ मंज़ूर करवाएँ।",
    availBreakUntil: "{time} बजे वापसी ({n} मिनट बाकी)। तब तक नए अनुरोध नहीं।", availActiveContinue: "आपकी स्वीकार की गई {n} डिलीवरी सामान्य रूप से जारी रहेंगी।",
    goOnline: "ऑनलाइन हों", goOffline: "ऑफ़लाइन हों", takeBreak: "ब्रेक लें", endBreak: "ब्रेक खत्म करें", minutesN: "{n} मिनट", hoursN: "{n} घंटा",
    workingHours: "काम का समय", hoursEnable: "तय समय में ही अनुरोध लें", hoursAnytime: "कभी भी", hoursStart: "से", hoursEnd: "तक",
    hoursHint: "भारतीय समय (IST)। आधी रात के बाद खत्म होने वाली शिफ़्ट (जैसे 22:00–02:00) उसी दिन की गिनी जाती है जिस दिन शुरू हुई।", saveHours: "काम का समय सहेजें",
    dayMon: "सोम", dayTue: "मंगल", dayWed: "बुध", dayThu: "गुरु", dayFri: "शुक्र", daySat: "शनि", daySun: "रवि",
    requestsPaused: "आप नए अनुरोधों के लिए उपलब्ध नहीं हैं (ऑफ़लाइन, ब्रेक पर या काम के समय से बाहर)।",
    "You are now online": "आप अब ऑनलाइन हैं", "You are now offline": "आप अब ऑफ़लाइन हैं", "Working hours saved": "काम का समय सहेजा गया",
    "Break started": "ब्रेक शुरू हुआ", "Break ended. You can get new requests again.": "ब्रेक खत्म। आपको फिर से नए अनुरोध मिलेंगे।",
    "Choose a break length": "ब्रेक की अवधि चुनें", "Go online before taking a break": "ब्रेक लेने से पहले ऑनलाइन हों",
    "Enter valid working hours": "सही काम का समय दर्ज करें", "Start and end time cannot be the same": "शुरू और खत्म होने का समय एक जैसा नहीं हो सकता", "Choose at least one working day": "कम से कम एक कार्य-दिवस चुनें",
    "You are not available for new deliveries. Go online and end your break first.": "आप नई डिलीवरी के लिए उपलब्ध नहीं हैं। पहले ऑनलाइन हों और ब्रेक खत्म करें।",
    "This delivery partner is not available right now (offline, on break or outside working hours)": "यह डिलीवरी पार्टनर अभी उपलब्ध नहीं है (ऑफ़लाइन, ब्रेक पर या काम के समय से बाहर)"
  }
};
