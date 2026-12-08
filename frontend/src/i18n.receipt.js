// Strings for payment receipts (keys start with "rc").
export const RECEIPT = {
  en: {
    viewReceipt: "Receipt", rcClose: "Close", rcLoading: "Preparing your receipt…", rcPrint: "Print / Save as PDF",
    rcPlaced: "Order placed! Your receipt is ready, and a copy has been emailed to you.",
    rcTitle_pending: "Order receipt", rcTitle_paid: "Payment receipt", rcTitle_cancelled: "Cancelled order",
    rcStamp_pending: "PAY ON DELIVERY", rcStamp_paid: "PAID", rcStamp_cancelled: "CANCELLED",
    rcNo: "Receipt no.", rcOrder: "Order", rcDate: "Date", rcCustomer: "Customer", rcAddress: "Delivery address", rcSlot: "Delivery slot", rcGstin: "GSTIN",
    rcItem: "Item", rcQty: "Qty × price", rcAmount: "Amount", rcNotAvail: "Not available",
    rcSubtotal: "Items total", rcDiscount: "Coupon discount", rcPoints: "Reward points used", rcDelivery: "Delivery fee", rcFree: "Free", rcTotal: "Total",
    rcMethod: "Payment method", rcCod: "Cash on Delivery", rcStatus: "Payment status",
    rcS_pending: "Pending: pay cash on delivery", rcS_paid: "Paid", rcS_cancelled: "Cancelled: nothing to pay",
    rcPaidAmt: "Amount paid", rcPaidOn: "Paid on", rcDue: "Amount due", rcRefunded: "Refunded", rcCancelReason: "Reason",
    rcProvisional: "The amount can change if a shop cannot supply an item. This receipt will show PAID once the cash is collected.",
    rcFooter: "This is a computer-generated receipt and needs no signature."
  },
  mr: {
    viewReceipt: "पावती", rcClose: "बंद करा", rcLoading: "तुमची पावती तयार होत आहे…", rcPrint: "प्रिंट / PDF म्हणून जतन करा",
    rcPlaced: "ऑर्डर दिली! तुमची पावती तयार आहे आणि तिची प्रत ईमेलवर पाठवली आहे.",
    rcTitle_pending: "ऑर्डर पावती", rcTitle_paid: "पेमेंट पावती", rcTitle_cancelled: "रद्द केलेली ऑर्डर",
    rcStamp_pending: "डिलिव्हरीवर पेमेंट", rcStamp_paid: "भरले", rcStamp_cancelled: "रद्द",
    rcNo: "पावती क्र.", rcOrder: "ऑर्डर", rcDate: "तारीख", rcCustomer: "ग्राहक", rcAddress: "डिलिव्हरी पत्ता", rcSlot: "डिलिव्हरीची वेळ", rcGstin: "GSTIN",
    rcItem: "वस्तू", rcQty: "संख्या × किंमत", rcAmount: "रक्कम", rcNotAvail: "उपलब्ध नाही",
    rcSubtotal: "वस्तूंची एकूण किंमत", rcDiscount: "कूपन सूट", rcPoints: "वापरलेले रिवॉर्ड पॉइंट्स", rcDelivery: "डिलिव्हरी शुल्क", rcFree: "मोफत", rcTotal: "एकूण",
    rcMethod: "पेमेंट पद्धत", rcCod: "कॅश ऑन डिलिव्हरी", rcStatus: "पेमेंट स्थिती",
    rcS_pending: "बाकी: डिलिव्हरीच्या वेळी रोख द्या", rcS_paid: "भरले", rcS_cancelled: "रद्द: काही भरायचे नाही",
    rcPaidAmt: "भरलेली रक्कम", rcPaidOn: "भरल्याची तारीख", rcDue: "देय रक्कम", rcRefunded: "परत केले", rcCancelReason: "कारण",
    rcProvisional: "एखादे दुकान वस्तू देऊ शकले नाही तर रक्कम बदलू शकते. रोख मिळाल्यावर ही पावती “भरले” दाखवेल.",
    rcFooter: "ही संगणकाने तयार केलेली पावती आहे, सहीची गरज नाही."
  },
  hi: {
    viewReceipt: "रसीद", rcClose: "बंद करें", rcLoading: "आपकी रसीद तैयार हो रही है…", rcPrint: "प्रिंट / PDF में सहेजें",
    rcPlaced: "ऑर्डर हो गया! आपकी रसीद तैयार है और उसकी कॉपी ईमेल पर भेज दी गई है।",
    rcTitle_pending: "ऑर्डर रसीद", rcTitle_paid: "भुगतान रसीद", rcTitle_cancelled: "रद्द ऑर्डर",
    rcStamp_pending: "डिलीवरी पर भुगतान", rcStamp_paid: "चुका दिया", rcStamp_cancelled: "रद्द",
    rcNo: "रसीद क्र.", rcOrder: "ऑर्डर", rcDate: "तारीख", rcCustomer: "ग्राहक", rcAddress: "डिलीवरी पता", rcSlot: "डिलीवरी का समय", rcGstin: "GSTIN",
    rcItem: "सामान", rcQty: "मात्रा × कीमत", rcAmount: "राशि", rcNotAvail: "उपलब्ध नहीं",
    rcSubtotal: "सामान का कुल", rcDiscount: "कूपन छूट", rcPoints: "इस्तेमाल किए रिवॉर्ड पॉइंट्स", rcDelivery: "डिलीवरी शुल्क", rcFree: "मुफ़्त", rcTotal: "कुल",
    rcMethod: "भुगतान का तरीका", rcCod: "कैश ऑन डिलीवरी", rcStatus: "भुगतान स्थिति",
    rcS_pending: "बाकी: डिलीवरी पर नकद दें", rcS_paid: "चुका दिया", rcS_cancelled: "रद्द: कुछ देना नहीं",
    rcPaidAmt: "चुकाई राशि", rcPaidOn: "भुगतान की तारीख", rcDue: "देय राशि", rcRefunded: "वापस किया", rcCancelReason: "कारण",
    rcProvisional: "अगर कोई दुकान सामान नहीं दे पाई तो राशि बदल सकती है। नकद मिलने पर यह रसीद “चुका दिया” दिखाएगी।",
    rcFooter: "यह कंप्यूटर से बनी रसीद है, हस्ताक्षर की ज़रूरत नहीं।"
  }
};
