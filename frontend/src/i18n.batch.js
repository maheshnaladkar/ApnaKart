// Strings for multiple order assignment (several compatible orders to one delivery partner). English sentences are API messages.
export const BATCH = {
  en: {
    batchTitle: "Assign orders together", batchHint: "Waiting orders whose drop points are close and whose delivery slots overlap can go to one partner in one step. The limits are in Admin → Delivery.",
    batchNone: "No orders can be grouped right now.", batchWaiting: "{n} order(s) waiting for a partner", batchUnbatchable: "{n} waiting order(s) have no map pin or delivery slot and cannot be grouped automatically.",
    batchOrdersN: "{n} orders", batchRouteKm: "about {n} km between stops", batchShared: "{n} shared shop(s)", batchSlotWindow: "Slots {from} – {to}",
    batchPickPartner: "Choose partner", batchAssignAll: "Assign all {n}", batchAssignAnyway: "Assign anyway", batchRefresh: "Refresh", batchStop: "Stop {n}",
    batchWhyCapacity: "A partner can carry {max} orders; this partner has {have} and you are adding {adding}.",
    batchWhyFar: "Orders #{a} and #{b} are {km} km apart.", batchWhySlot: "Orders #{a} and #{b} have delivery slots {min} min apart.", batchWhyPin: "Order #{a} or #{b} has no map pin.", batchWhyNoSlot: "Order #{a} or #{b} has no delivery slot.",
    batchTag: "Batch of {n}", batchOffered: "{n} nearby orders offered together", batchAcceptAll: "Accept all {n}", batchRejectAll: "Reject all {n}",
    setBatchMax: "Max open orders per partner (1 = no batching)", setBatchKm: "Max distance between drops in a batch (km)", setBatchGap: "Max gap between delivery slots in a batch (minutes, 0 = same or back-to-back)", batchSettingsHint: "Multiple order assignment: orders are grouped for one partner only when their drop points and slots fit these limits.",
    "Choose at least 2 orders to assign together": "Choose at least 2 orders to assign together", "Too many orders in one batch": "Too many orders in one batch",
    "Only confirmed or packed orders without a delivery partner can be assigned together": "Only confirmed or packed orders without a delivery partner can be assigned together",
    "These orders cannot go to one partner together": "These orders cannot go to one partner together", "One of these orders was just taken or changed. Reload and try again.": "One of these orders was just taken or changed. Reload and try again.",
    "Orders assigned together. Waiting for the partner to accept.": "Orders assigned together. Waiting for the partner to accept.", "Orders accepted": "Orders accepted",
    "A partner must be able to carry at least 1 order": "A partner must be able to carry at least 1 order", "There is no assignment to accept on this batch": "There is no assignment to accept on this batch"
  },
  mr: {
    batchTitle: "ऑर्डर एकत्र द्या", batchHint: "ज्यांचे डिलिव्हरी ठिकाण जवळ आहे आणि वेळा जुळतात अशा प्रतीक्षेतील ऑर्डर एका पार्टनरला एकाच वेळी देता येतात. मर्यादा Admin → डिलिव्हरी मध्ये आहेत.",
    batchNone: "सध्या एकत्र करता येतील अशा ऑर्डर नाहीत.", batchWaiting: "{n} ऑर्डर पार्टनरच्या प्रतीक्षेत", batchUnbatchable: "{n} ऑर्डरला नकाशा पिन किंवा डिलिव्हरी वेळ नाही, त्या आपोआप एकत्र करता येत नाहीत.",
    batchOrdersN: "{n} ऑर्डर", batchRouteKm: "थांब्यांमध्ये सुमारे {n} किमी", batchShared: "{n} समान दुकान", batchSlotWindow: "वेळ {from} – {to}",
    batchPickPartner: "पार्टनर निवडा", batchAssignAll: "सर्व {n} द्या", batchAssignAnyway: "तरीही द्या", batchRefresh: "रिफ्रेश", batchStop: "थांबा {n}",
    batchWhyCapacity: "एक पार्टनर {max} ऑर्डर घेऊ शकतो; या पार्टनरकडे {have} आहेत आणि तुम्ही {adding} जोडत आहात.",
    batchWhyFar: "ऑर्डर #{a} आणि #{b} मध्ये {km} किमी अंतर आहे.", batchWhySlot: "ऑर्डर #{a} आणि #{b} च्या डिलिव्हरी वेळांमध्ये {min} मिनिटांचा फरक आहे.", batchWhyPin: "ऑर्डर #{a} किंवा #{b} ला नकाशा पिन नाही.", batchWhyNoSlot: "ऑर्डर #{a} किंवा #{b} ला डिलिव्हरी वेळ नाही.",
    batchTag: "{n} ऑर्डरचा गट", batchOffered: "जवळच्या {n} ऑर्डर एकत्र दिल्या आहेत", batchAcceptAll: "सर्व {n} स्वीकारा", batchRejectAll: "सर्व {n} नाकारा",
    setBatchMax: "प्रति पार्टनर जास्तीत जास्त खुल्या ऑर्डर (1 = एकत्र करणे बंद)", setBatchKm: "गटातील डिलिव्हरी ठिकाणांमधील कमाल अंतर (किमी)", setBatchGap: "गटातील डिलिव्हरी वेळांमधील कमाल फरक (मिनिटे, 0 = एकच किंवा लागून)", batchSettingsHint: "एकत्र ऑर्डर देणे: डिलिव्हरी ठिकाण आणि वेळा या मर्यादांत बसल्यासच ऑर्डर एका पार्टनरसाठी एकत्र केल्या जातात.",
    "Choose at least 2 orders to assign together": "एकत्र देण्यासाठी किमान 2 ऑर्डर निवडा", "Too many orders in one batch": "एका गटात खूप ऑर्डर आहेत",
    "Only confirmed or packed orders without a delivery partner can be assigned together": "पार्टनर नसलेल्या कन्फर्म किंवा पॅक झालेल्या ऑर्डरच एकत्र देता येतात",
    "These orders cannot go to one partner together": "या ऑर्डर एका पार्टनरला एकत्र देता येत नाहीत", "One of these orders was just taken or changed. Reload and try again.": "यातील एक ऑर्डर आत्ताच घेतली गेली किंवा बदलली. पुन्हा लोड करून प्रयत्न करा.",
    "Orders assigned together. Waiting for the partner to accept.": "ऑर्डर एकत्र दिल्या. पार्टनरच्या स्वीकाराची प्रतीक्षा.", "Orders accepted": "ऑर्डर स्वीकारल्या",
    "A partner must be able to carry at least 1 order": "पार्टनर किमान 1 ऑर्डर घेऊ शकला पाहिजे", "There is no assignment to accept on this batch": "या गटात स्वीकारण्यासाठी काही नाही"
  },
  hi: {
    batchTitle: "ऑर्डर साथ में सौंपें", batchHint: "जिन प्रतीक्षारत ऑर्डर के डिलीवरी स्थान पास हैं और समय मेल खाते हैं, उन्हें एक पार्टनर को एक साथ सौंपा जा सकता है। सीमाएँ Admin → डिलीवरी में हैं।",
    batchNone: "अभी साथ में जोड़ने लायक ऑर्डर नहीं हैं।", batchWaiting: "{n} ऑर्डर पार्टनर की प्रतीक्षा में", batchUnbatchable: "{n} ऑर्डर में मैप पिन या डिलीवरी समय नहीं है, इन्हें अपने आप नहीं जोड़ा जा सकता।",
    batchOrdersN: "{n} ऑर्डर", batchRouteKm: "स्टॉप के बीच लगभग {n} किमी", batchShared: "{n} साझा दुकान", batchSlotWindow: "समय {from} – {to}",
    batchPickPartner: "पार्टनर चुनें", batchAssignAll: "सभी {n} सौंपें", batchAssignAnyway: "फिर भी सौंपें", batchRefresh: "रीफ़्रेश", batchStop: "स्टॉप {n}",
    batchWhyCapacity: "एक पार्टनर {max} ऑर्डर ले सकता है; इस पार्टनर के पास {have} हैं और आप {adding} जोड़ रहे हैं।",
    batchWhyFar: "ऑर्डर #{a} और #{b} के बीच {km} किमी की दूरी है।", batchWhySlot: "ऑर्डर #{a} और #{b} के डिलीवरी समय में {min} मिनट का अंतर है।", batchWhyPin: "ऑर्डर #{a} या #{b} में मैप पिन नहीं है।", batchWhyNoSlot: "ऑर्डर #{a} या #{b} में डिलीवरी समय नहीं है।",
    batchTag: "{n} ऑर्डर का समूह", batchOffered: "पास के {n} ऑर्डर साथ में दिए गए हैं", batchAcceptAll: "सभी {n} स्वीकार करें", batchRejectAll: "सभी {n} अस्वीकार करें",
    setBatchMax: "प्रति पार्टनर अधिकतम खुले ऑर्डर (1 = समूह बंद)", setBatchKm: "समूह में डिलीवरी स्थानों के बीच अधिकतम दूरी (किमी)", setBatchGap: "समूह में डिलीवरी समय के बीच अधिकतम अंतर (मिनट, 0 = वही या लगातार)", batchSettingsHint: "ऑर्डर साथ में सौंपना: डिलीवरी स्थान और समय इन सीमाओं में हों तभी ऑर्डर एक पार्टनर के लिए जोड़े जाते हैं।",
    "Choose at least 2 orders to assign together": "साथ में सौंपने के लिए कम से कम 2 ऑर्डर चुनें", "Too many orders in one batch": "एक समूह में बहुत ज़्यादा ऑर्डर हैं",
    "Only confirmed or packed orders without a delivery partner can be assigned together": "बिना पार्टनर वाले कन्फ़र्म या पैक ऑर्डर ही साथ में सौंपे जा सकते हैं",
    "These orders cannot go to one partner together": "ये ऑर्डर एक पार्टनर को साथ में नहीं दिए जा सकते", "One of these orders was just taken or changed. Reload and try again.": "इनमें से एक ऑर्डर अभी ले लिया गया या बदल गया। फिर से लोड करके कोशिश करें।",
    "Orders assigned together. Waiting for the partner to accept.": "ऑर्डर साथ में सौंपे गए। पार्टनर के स्वीकार करने की प्रतीक्षा।", "Orders accepted": "ऑर्डर स्वीकार किए गए",
    "A partner must be able to carry at least 1 order": "पार्टनर कम से कम 1 ऑर्डर ले सके", "There is no assignment to accept on this batch": "इस समूह में स्वीकार करने के लिए कुछ नहीं है"
  }
};
