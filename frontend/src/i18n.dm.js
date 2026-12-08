// Strings for Delivery Management (requests, reject, pickup, completion). English sentences double as API messages.
export const DM = {
  en: {
    rejectedBy: "Rejected by", delTabRequests: "New requests", statRequests: "New requests", noRequests: "No new delivery requests right now. You will get a notification when a packed order is ready.",
    readyForPickup: "Packed and ready for pickup", beingPacked: "The shop is still packing this order",
    rejectRequest: "Reject", rejectReason: "Why are you rejecting?", confirmReject: "Confirm reject",
    rejFar: "Too far from me", rejBusy: "Busy with another delivery", rejVehicle: "Vehicle problem", rejOther: "Other",
    pickupTick: "I have collected all items from the shop", confirmPickup: "Confirm pickup", pickedUpAt: "Picked up at {time}",
    cashTick: "I collected ₹{n} in cash from the customer", deliveredAtLine: "Delivered at {time}", cashCollectedLine: "₹{n} cash collected",
    "Delivery request rejected": "Delivery request rejected",
    "There is no delivery request to reject on this order": "There is no delivery request to reject on this order",
    "Pickup confirmed. Deliver it and ask the customer for the OTP.": "Pickup confirmed. Deliver it and ask the customer for the OTP.",
    "This order cannot be picked up right now. It must be accepted by you and packed by the shop.": "This order cannot be picked up right now. It must be accepted by you and packed by the shop.",
    "Confirm that you collected the cash before completing the delivery": "Confirm that you collected the cash before completing the delivery"
  },
  mr: {
    rejectedBy: "यांनी नाकारली", delTabRequests: "नवीन विनंत्या", statRequests: "नवीन विनंत्या", noRequests: "सध्या नवीन डिलिव्हरी विनंती नाही. पॅक झालेली ऑर्डर तयार झाल्यावर तुम्हाला सूचना मिळेल.",
    readyForPickup: "पॅक झाली, घेण्यासाठी तयार", beingPacked: "दुकान अजून ही ऑर्डर पॅक करत आहे",
    rejectRequest: "नाकारा", rejectReason: "नाकारण्याचे कारण?", confirmReject: "नाकारणे निश्चित करा",
    rejFar: "माझ्यापासून खूप दूर", rejBusy: "दुसऱ्या डिलिव्हरीत व्यस्त", rejVehicle: "वाहनाची अडचण", rejOther: "इतर",
    pickupTick: "मी दुकानातून सर्व वस्तू घेतल्या आहेत", confirmPickup: "पिकअप निश्चित करा", pickedUpAt: "{time} वाजता घेतली",
    cashTick: "मी ग्राहकाकडून ₹{n} रोख घेतले", deliveredAtLine: "{time} वाजता पोहोचली", cashCollectedLine: "₹{n} रोख मिळाले",
    "Delivery request rejected": "डिलिव्हरी विनंती नाकारली",
    "There is no delivery request to reject on this order": "या ऑर्डरवर नाकारण्यासाठी डिलिव्हरी विनंती नाही",
    "Pickup confirmed. Deliver it and ask the customer for the OTP.": "पिकअप निश्चित झाले. डिलिव्हरी करा आणि ग्राहकाकडून OTP मागा.",
    "This order cannot be picked up right now. It must be accepted by you and packed by the shop.": "ही ऑर्डर आता घेता येत नाही. ती तुम्ही स्वीकारलेली आणि दुकानाने पॅक केलेली असावी.",
    "Confirm that you collected the cash before completing the delivery": "डिलिव्हरी पूर्ण करण्यापूर्वी रोख घेतल्याचे निश्चित करा"
  },
  hi: {
    rejectedBy: "इन्होंने अस्वीकारा", delTabRequests: "नए अनुरोध", statRequests: "नए अनुरोध", noRequests: "अभी कोई नया डिलीवरी अनुरोध नहीं है। पैक हुआ ऑर्डर तैयार होते ही आपको सूचना मिलेगी।",
    readyForPickup: "पैक हो गया, लेने के लिए तैयार", beingPacked: "दुकान अभी यह ऑर्डर पैक कर रही है",
    rejectRequest: "अस्वीकारें", rejectReason: "अस्वीकार करने का कारण?", confirmReject: "अस्वीकार की पुष्टि करें",
    rejFar: "मुझसे बहुत दूर", rejBusy: "दूसरी डिलीवरी में व्यस्त", rejVehicle: "वाहन में समस्या", rejOther: "अन्य",
    pickupTick: "मैंने दुकान से सारा सामान ले लिया है", confirmPickup: "पिकअप की पुष्टि करें", pickedUpAt: "{time} बजे लिया",
    cashTick: "मैंने ग्राहक से ₹{n} नकद लिए", deliveredAtLine: "{time} बजे पहुँचाया", cashCollectedLine: "₹{n} नकद मिले",
    "Delivery request rejected": "डिलीवरी अनुरोध अस्वीकार किया गया",
    "There is no delivery request to reject on this order": "इस ऑर्डर पर अस्वीकार करने के लिए कोई डिलीवरी अनुरोध नहीं है",
    "Pickup confirmed. Deliver it and ask the customer for the OTP.": "पिकअप की पुष्टि हुई। डिलीवरी करें और ग्राहक से OTP माँगें।",
    "This order cannot be picked up right now. It must be accepted by you and packed by the shop.": "यह ऑर्डर अभी नहीं लिया जा सकता। इसे आपने स्वीकार किया हो और दुकान ने पैक किया हो।",
    "Confirm that you collected the cash before completing the delivery": "डिलीवरी पूरी करने से पहले नकद लेने की पुष्टि करें"
  }
};
