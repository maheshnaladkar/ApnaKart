import User from "../models/User.js";
import Notification from "../models/Notification.js";
import {sendMail} from "./mailer.js";
import {sendText} from "./messaging.js";
import {isVerifiedPartner} from "./partnerDocs.js";
import {isAvailable} from "./availability.js";

// Texts per language. {id} = short order number. Everything here is plain text, safe for SMS / WhatsApp / email.
const T = {
 en:{
  placed:["Order placed","Order #{id} is placed. The shops are confirming availability."],
  new_order:["New order","Order #{id} has items from your shop. Please confirm availability in the app."],
  accepted:["Order confirmed","Order #{id} is confirmed and will be packed soon."],
  packed:["Order packed","Order #{id} is packed and waiting for a delivery partner."],
  partner_assigned:["Delivery partner assigned","{name} will deliver order #{id}."],
  delivery_offer:["New delivery for you","Order #{id} has been assigned to you. Open the app to accept it."],
  prep_started:["Preparing your order","A shop has started preparing order #{id}. About {min} min to go."],
  ready_for_pickup:["Order ready for pickup","Order #{id} is ready. Please collect it from the shop."],
  delivery_batch:["New deliveries for you","{n} nearby orders have been assigned to you together. Open the app to accept them."],
  delivery_otp:["Your delivery OTP","Delivery OTP for order #{id} is {otp}. Share it only with the delivery partner when you receive the parcel."],
  delivery_request:["New delivery request","Order #{id} is packed and ready for pickup. Open the app to take it."],
  pickup_request:["Delivery partner at your shop","{name} is at your shop for order #{id}. Ask for the pickup code and enter it in your dashboard."],
  pickup_done:["Pickup confirmed","{shop} confirmed the handover of order #{id}."],
  shop_doc_uploaded:["Shop documents to review","{shop} uploaded a shop document. Open Admin → Vendors to review it."],
  shop_verified:["Shop documents verified","All your shop documents are approved. Thank you!"],
  delivery_declined:["Delivery declined","A delivery partner declined order #{id}. {reason}"],
  out_for_delivery:["Out for delivery","Order #{id} is on its way. Share OTP {otp} with the delivery partner when it arrives."],
  delivered:["Order delivered","Order #{id} was delivered. Thank you! Please rate your order in the app."],
  cancelled:["Order cancelled","Order #{id} was cancelled. {reason}"],
  cancelled_vendor:["Order cancelled","Order #{id} was cancelled."],
  refund_approved:["Refund approved","Your refund of ₹{amount} for order #{id} is approved."],
  refund_rejected:["Refund not approved","Your refund request for order #{id} was not approved. {note}"],
  return_requested:["Return request","A customer wants to return {n} item(s) from order #{id}. Review the photos and decide in Returns."],
  return_approved:["Return approved","Your return for order #{id} is approved. A delivery partner will collect it. Keep your pickup code ready."],
  return_rejected:["Return not approved","Your return request for order #{id} was not approved. {note}"],
  return_pickup_request:["Return pickup available","A return from order #{id} is ready to be collected. Open the app to take it."],
  return_claimed:["Return pickup assigned","{name} will collect your return for order #{id}. Share the pickup code only when the item is handed over."],
  return_picked:["Return collected","Your return for order #{id} was collected and is on its way to the shop."],
  return_pickup_failed:["Return not collected","{name} could not collect the return for order #{id}: {note}"],
  return_arrived:["Return at your shop","{name} brought the returned item for order #{id}. Please check it and confirm receipt in Returns."],
  return_received:["Return received","The shop received your return for order #{id}. Your refund will be processed soon."],
  return_refunded:["Refund processed","Your refund of ₹{amount} for the return of order #{id} has been processed."],
  return_admin_approved:["Return approved by Admin","Admin approved the return for order #{id}. A delivery partner will collect it and bring it to your shop."],
  return_admin_rejected:["Return rejected by Admin","Admin rejected the return for order #{id}. {note}"],
  return_issue:["Return needs attention","Return for order #{id}: {note}"],
  new_review:["New review","{name} rated {target} {stars}★."],
  low_stock:["Item almost out", "{name} has only {n} left. Restock soon."],
  out_of_stock:["Item out of stock", "{name} is now out of stock. Customers cannot order it until you restock."],
   back_in_stock:["Back in stock","{name} is back in stock. Order soon, stock is limited."],
  price_drop:["Price dropped","{name} is now ₹{to} (was ₹{from}). Order soon, the price may change."],
  issue_reported:["Order problem reported","A customer reported {kind} on order #{id}. Open Issues to take a look."],
  issue_escalated:["Report sent to Admin","A customer asked Admin to look again at a report on order #{id}. Open Issues to decide."],
  issue_accepted:["Report accepted","Your report about order #{id} was accepted. Your refund will be recorded soon."],
  issue_resolved:["Problem sorted","Your report about order #{id} is resolved: {outcome}. {note}"],
  issue_rejected:["Report not accepted","Your report about order #{id} was not accepted. {note}"],
  issue_refund_due:["Refund to record","Order #{id}: a refund of up to ₹{amount} has been agreed. Open Issues to record it."],
  issue_refunded:["Refund recorded","A refund of ₹{amount} for the problem you reported on order #{id} has been recorded."],
  expiry_near:["Products expiring soon","{n} product(s) expire within {days} days: {names}. Sell them quickly, run a flash sale or remove them."],
  expiry_expired:["Products expired","{n} product(s) have expired and are hidden from customers: {names}. Remove them or update the expiry date after restocking."],
  batch_expiring:["Batches expiring soon","{n} batch(es) expire within {days} days: {names}. Sell them first, run a flash sale or plan a write-off."],
  batch_expired:["Batches expired and removed","{n} expired batch(es) were taken out of your stock: {names}. Check Batches & expiry."],
  points_earned:["Reward points earned","You earned {n} points on order #{id}. Use them at checkout."],
  points_returned:["Reward points returned","{n} points from order #{id} are back in your account."],
  doc_rejected:["Document needs attention","Your {doc} was not accepted: {note} Please upload it again."],
  partner_verified:["You are verified","All your documents are approved. You can now accept deliveries."],
  payout_recorded:["Payment received","₹{amount} has been paid to you. See Earnings in the app."],
  fraud_alert:["Suspicious activity","{name}: {what}. Open Fraud alerts in the admin panel to review."],
  chat_message:["New message","{name} sent you a message. Open Chat to reply."]
 },
 mr:{
  placed:["ऑर्डर दिली","ऑर्डर #{id} दिली गेली. दुकाने वस्तूंची उपलब्धता तपासत आहेत."],
  new_order:["नवीन ऑर्डर","ऑर्डर #{id} मध्ये तुमच्या दुकानातील वस्तू आहेत. कृपया अॅपमध्ये उपलब्धता कळवा."],
  accepted:["ऑर्डर निश्चित झाली","ऑर्डर #{id} निश्चित झाली आहे आणि लवकरच पॅक केली जाईल."],
  packed:["ऑर्डर पॅक झाली","ऑर्डर #{id} पॅक झाली असून डिलिव्हरी पार्टनरची वाट पाहत आहे."],
  partner_assigned:["डिलिव्हरी पार्टनर नेमला","ऑर्डर #{id} {name} पोहोचवणार आहेत."],
  delivery_offer:["तुमच्यासाठी नवीन डिलिव्हरी","ऑर्डर #{id} तुम्हाला दिली आहे. स्वीकारण्यासाठी अॅप उघडा."],
  prep_started:["ऑर्डर तयार होत आहे","एका दुकानाने ऑर्डर #{id} तयार करणे सुरू केले आहे. सुमारे {min} मिनिटे."],
  ready_for_pickup:["ऑर्डर पिकअपसाठी तयार","ऑर्डर #{id} तयार आहे. कृपया दुकानातून घ्या."],
  delivery_batch:["तुमच्यासाठी नवीन डिलिव्हरी","जवळच्या {n} ऑर्डर तुम्हाला एकत्र दिल्या आहेत. स्वीकारण्यासाठी अॅप उघडा."],
  delivery_otp:["तुमचा डिलिव्हरी OTP","ऑर्डर #{id} चा डिलिव्हरी OTP {otp} आहे. पार्सल मिळाल्यावरच तो डिलिव्हरी पार्टनरला सांगा."],
  delivery_request:["नवीन डिलिव्हरी विनंती","ऑर्डर #{id} पॅक झाली असून घेण्यासाठी तयार आहे. घेण्यासाठी अॅप उघडा."],
  pickup_request:["डिलिव्हरी पार्टनर तुमच्या दुकानात","{name} ऑर्डर #{id} साठी तुमच्या दुकानात आले आहेत. पिकअप कोड विचारा आणि डॅशबोर्डमध्ये टाका."],
  pickup_done:["पिकअप निश्चित","{shop} ने ऑर्डर #{id} चा ताबा दिल्याची खात्री केली."],
  shop_doc_uploaded:["दुकानाची कागदपत्रे तपासा","{shop} ने दुकानाचे कागदपत्र अपलोड केले. तपासण्यासाठी अ‍ॅडमिन → विक्रेते उघडा."],
  shop_verified:["दुकानाची कागदपत्रे पडताळली","तुमची सर्व दुकान कागदपत्रे मंजूर झाली. धन्यवाद!"],
  delivery_declined:["डिलिव्हरी नाकारली","डिलिव्हरी पार्टनरने ऑर्डर #{id} नाकारली. {reason}"],
  out_for_delivery:["डिलिव्हरीसाठी निघाली","ऑर्डर #{id} मार्गावर आहे. पोहोचल्यावर डिलिव्हरी पार्टनरला OTP {otp} सांगा."],
  delivered:["ऑर्डर पोहोचली","ऑर्डर #{id} पोहोचली. धन्यवाद! कृपया अॅपमध्ये ऑर्डरला रेटिंग द्या."],
  cancelled:["ऑर्डर रद्द झाली","ऑर्डर #{id} रद्द झाली. {reason}"],
  cancelled_vendor:["ऑर्डर रद्द झाली","ऑर्डर #{id} रद्द झाली."],
  refund_approved:["रिफंड मंजूर","ऑर्डर #{id} साठी ₹{amount} चा रिफंड मंजूर झाला."],
  refund_rejected:["रिफंड मंजूर नाही","ऑर्डर #{id} साठीची रिफंड विनंती मंजूर झाली नाही. {note}"],
  return_requested:["परतीची विनंती","ऑर्डर #{id} मधील {n} वस्तू परत करायच्या आहेत. फोटो पाहून रिटर्न्स मध्ये निर्णय घ्या."],
  return_approved:["परतावा मंजूर","ऑर्डर #{id} ची परतीची विनंती मंजूर झाली. डिलिव्हरी पार्टनर वस्तू घेऊन जाईल. पिकअप कोड तयार ठेवा."],
  return_rejected:["परतीची विनंती मंजूर नाही","ऑर्डर #{id} ची परतीची विनंती मंजूर झाली नाही. {note}"],
  return_pickup_request:["परतीचे पिकअप उपलब्ध","ऑर्डर #{id} मधील परत वस्तू घेण्यासाठी तयार आहे. अॅप उघडून स्वीकारा."],
  return_claimed:["परतीचे पिकअप नेमले","{name} ऑर्डर #{id} ची परत वस्तू घेऊन जातील. वस्तू देताना फक्त तेव्हाच पिकअप कोड सांगा."],
  return_picked:["परत वस्तू घेतली","ऑर्डर #{id} ची परत वस्तू घेतली असून दुकानाकडे जात आहे."],
  return_pickup_failed:["परत वस्तू घेतली नाही","{name} ऑर्डर #{id} ची परत वस्तू घेऊ शकले नाहीत: {note}"],
  return_arrived:["परत वस्तू दुकानात","{name} यांनी ऑर्डर #{id} ची परत वस्तू आणली. तपासून रिटर्न्स मध्ये मिळाल्याची खात्री करा."],
  return_received:["परत वस्तू मिळाली","दुकानाला ऑर्डर #{id} ची परत वस्तू मिळाली. तुमचा रिफंड लवकरच दिला जाईल."],
  return_refunded:["रिफंड दिला","ऑर्डर #{id} च्या परतीसाठी ₹{amount} चा रिफंड दिला आहे."],
  return_admin_approved:["ॲडमिनने परतावा मंजूर केला","ॲडमिनने ऑर्डर #{id} चा परतावा मंजूर केला. डिलिव्हरी पार्टनर वस्तू घेऊन तुमच्या दुकानात आणेल."],
  return_admin_rejected:["ॲडमिनने परतावा नाकारला","ॲडमिनने ऑर्डर #{id} चा परतावा नाकारला. {note}"],
  return_issue:["परतीकडे लक्ष हवे","ऑर्डर #{id} ची परत वस्तू: {note}"],
  new_review:["नवीन रिव्ह्यू","{name} यांनी {target} ला {stars}★ रेटिंग दिले."],
  low_stock:["वस्तू संपत आली आहे", "{name} चे फक्त {n} शिल्लक आहे. लवकरच साठा भरा."],
  out_of_stock:["वस्तू संपली", "{name} संपले आहे. साठा भरेपर्यंत ऑर्डर घेता येणार नाही."],
   back_in_stock:["पुन्हा उपलब्ध","{name} पुन्हा उपलब्ध झाले आहे. लवकर ऑर्डर करा, साठा मर्यादित आहे."],
  price_drop:["किंमत कमी झाली","{name} आता ₹{to} आहे (आधी ₹{from}). लवकर ऑर्डर करा, किंमत बदलू शकते."],
  issue_reported:["ऑर्डरमध्ये समस्या कळवली","एका ग्राहकाने ऑर्डर #{id} मध्ये {kind} कळवले आहे. पाहण्यासाठी समस्या उघडा."],
  issue_escalated:["तक्रार ॲडमिनकडे गेली","एका ग्राहकाने ऑर्डर #{id} ची तक्रार ॲडमिनने पुन्हा तपासावी असे सांगितले आहे. निर्णयासाठी समस्या उघडा."],
  issue_accepted:["तक्रार मान्य","ऑर्डर #{id} बद्दलची तुमची तक्रार मान्य झाली. तुमचा रिफंड लवकरच नोंदवला जाईल."],
  issue_resolved:["समस्या सुटली","ऑर्डर #{id} बद्दलची तुमची तक्रार सोडवली: {outcome}. {note}"],
  issue_rejected:["तक्रार मान्य नाही","ऑर्डर #{id} बद्दलची तुमची तक्रार मान्य झाली नाही. {note}"],
  issue_refund_due:["रिफंड नोंदवायचा आहे","ऑर्डर #{id}: ₹{amount} पर्यंतचा रिफंड मान्य झाला आहे. नोंदवण्यासाठी समस्या उघडा."],
  issue_refunded:["रिफंड नोंदवला","ऑर्डर #{id} मध्ये तुम्ही कळवलेल्या समस्येसाठी ₹{amount} चा रिफंड नोंदवला आहे."],
  expiry_near:["लवकरच मुदत संपणारी उत्पादने","{n} उत्पादनांची मुदत {days} दिवसांत संपते: {names}. लवकर विका, फ्लॅश सेल लावा किंवा काढून टाका."],
  expiry_expired:["मुदत संपलेली उत्पादने","{n} उत्पादनांची मुदत संपली आहे आणि ती ग्राहकांना दिसत नाहीत: {names}. ती काढून टाका किंवा नवीन साठा आल्यावर मुदत बदला."],
  batch_expiring:["लवकरच मुदत संपणारे बॅच","{n} बॅचची मुदत {days} दिवसांत संपते: {names}. आधी विका, फ्लॅश सेल लावा किंवा राइट-ऑफ ठरवा."],
  batch_expired:["बॅच एक्स्पायर होऊन स्टॉकमधून काढले","{n} एक्स्पायर्ड बॅच तुमच्या स्टॉकमधून काढले: {names}. बॅच आणि एक्स्पायरी तपासा."],
  points_earned:["रिवॉर्ड पॉइंट्स मिळाले","ऑर्डर #{id} वर तुम्हाला {n} पॉइंट्स मिळाले. चेकआउटला वापरा."],
  points_returned:["रिवॉर्ड पॉइंट्स परत","ऑर्डर #{id} चे {n} पॉइंट्स तुमच्या खात्यात परत आले."],
  doc_rejected:["कागदपत्रात दुरुस्ती हवी","तुमचे {doc} स्वीकारले गेले नाही: {note} कृपया पुन्हा अपलोड करा."],
  partner_verified:["तुम्ही पडताळले गेला आहात","तुमची सर्व कागदपत्रे मंजूर झाली आहेत. आता तुम्ही डिलिव्हरी स्वीकारू शकता."],
  payout_recorded:["पेमेंट मिळाले","तुम्हाला ₹{amount} दिले गेले आहेत. अॅपमध्ये कमाई पहा."],
  fraud_alert:["संशयास्पद हालचाल","{name}: {what}. तपासण्यासाठी ॲडमिन पॅनेलमधील फसवणूक सूचना उघडा."],
  chat_message:["नवीन संदेश","{name} यांनी तुम्हाला संदेश पाठवला आहे. उत्तर देण्यासाठी चॅट उघडा."]
 },
 hi:{
  placed:["ऑर्डर दिया गया","ऑर्डर #{id} दिया गया। दुकानें सामान की उपलब्धता जाँच रही हैं।"],
  new_order:["नया ऑर्डर","ऑर्डर #{id} में आपकी दुकान का सामान है। कृपया ऐप में उपलब्धता बताएँ।"],
  accepted:["ऑर्डर पक्का हुआ","ऑर्डर #{id} पक्का हो गया है और जल्द पैक किया जाएगा।"],
  packed:["ऑर्डर पैक हुआ","ऑर्डर #{id} पैक हो गया है और डिलीवरी पार्टनर का इंतज़ार कर रहा है।"],
  partner_assigned:["डिलीवरी पार्टनर तय हुआ","ऑर्डर #{id} {name} पहुँचाएँगे।"],
  delivery_offer:["आपके लिए नई डिलीवरी","ऑर्डर #{id} आपको सौंपा गया है। स्वीकार करने के लिए ऐप खोलें।"],
  prep_started:["ऑर्डर तैयार हो रहा है","एक दुकान ने ऑर्डर #{id} तैयार करना शुरू किया है। लगभग {min} मिनट।"],
  ready_for_pickup:["ऑर्डर पिकअप के लिए तैयार","ऑर्डर #{id} तैयार है। कृपया दुकान से ले लें।"],
  delivery_batch:["आपके लिए नई डिलीवरी","पास के {n} ऑर्डर आपको एक साथ सौंपे गए हैं। स्वीकार करने के लिए ऐप खोलें।"],
  delivery_otp:["आपका डिलीवरी OTP","ऑर्डर #{id} का डिलीवरी OTP {otp} है। पार्सल मिलने पर ही इसे डिलीवरी पार्टनर को बताएँ।"],
  delivery_request:["नया डिलीवरी अनुरोध","ऑर्डर #{id} पैक हो गया है और लेने के लिए तैयार है। लेने के लिए ऐप खोलें।"],
  pickup_request:["डिलीवरी पार्टनर आपकी दुकान पर","{name} ऑर्डर #{id} के लिए आपकी दुकान पर हैं। पिकअप कोड पूछें और डैशबोर्ड में डालें।"],
  pickup_done:["पिकअप पक्का हुआ","{shop} ने ऑर्डर #{id} का हैंडओवर पक्का किया।"],
  shop_doc_uploaded:["दुकान के दस्तावेज़ जाँचें","{shop} ने दुकान का दस्तावेज़ अपलोड किया। जाँचने के लिए एडमिन → विक्रेता खोलें।"],
  shop_verified:["दुकान के दस्तावेज़ सत्यापित","आपके सभी दुकान दस्तावेज़ मंज़ूर हो गए। धन्यवाद!"],
  delivery_declined:["डिलीवरी अस्वीकार","डिलीवरी पार्टनर ने ऑर्डर #{id} अस्वीकार किया। {reason}"],
  out_for_delivery:["डिलीवरी के लिए निकला","ऑर्डर #{id} रास्ते में है। पहुँचने पर डिलीवरी पार्टनर को OTP {otp} बताएँ।"],
  delivered:["ऑर्डर पहुँच गया","ऑर्डर #{id} पहुँच गया। धन्यवाद! कृपया ऐप में ऑर्डर को रेट करें।"],
  cancelled:["ऑर्डर रद्द हुआ","ऑर्डर #{id} रद्द हो गया। {reason}"],
  cancelled_vendor:["ऑर्डर रद्द हुआ","ऑर्डर #{id} रद्द हो गया।"],
  refund_approved:["रिफ़ंड मंज़ूर","ऑर्डर #{id} के लिए ₹{amount} का रिफ़ंड मंज़ूर हुआ।"],
  refund_rejected:["रिफ़ंड मंज़ूर नहीं","ऑर्डर #{id} का रिफ़ंड अनुरोध मंज़ूर नहीं हुआ। {note}"],
  return_requested:["वापसी का अनुरोध","ऑर्डर #{id} की {n} चीज़ें वापस करनी हैं। फ़ोटो देखकर रिटर्न्स में फ़ैसला करें।"],
  return_approved:["वापसी मंज़ूर","ऑर्डर #{id} की वापसी मंज़ूर हुई। डिलीवरी पार्टनर सामान लेने आएगा। पिकअप कोड तैयार रखें।"],
  return_rejected:["वापसी मंज़ूर नहीं","ऑर्डर #{id} का वापसी अनुरोध मंज़ूर नहीं हुआ। {note}"],
  return_pickup_request:["वापसी पिकअप उपलब्ध","ऑर्डर #{id} का वापसी सामान लेने के लिए तैयार है। ऐप खोलकर स्वीकार करें।"],
  return_claimed:["वापसी पिकअप तय","{name} ऑर्डर #{id} का वापसी सामान लेने आएँगे। पिकअप कोड तभी बताएँ जब सामान सौंपें।"],
  return_picked:["वापसी सामान ले लिया","ऑर्डर #{id} का वापसी सामान ले लिया गया है और दुकान की ओर जा रहा है।"],
  return_pickup_failed:["वापसी सामान नहीं लिया","{name} ऑर्डर #{id} का वापसी सामान नहीं ले सके: {note}"],
  return_arrived:["वापसी सामान दुकान पर","{name} ऑर्डर #{id} का वापसी सामान लाए हैं। जाँचकर रिटर्न्स में प्राप्ति की पुष्टि करें।"],
  return_received:["वापसी सामान मिला","दुकान को ऑर्डर #{id} का वापसी सामान मिल गया। आपका रिफ़ंड जल्द दिया जाएगा।"],
  return_refunded:["रिफ़ंड हो गया","ऑर्डर #{id} की वापसी के लिए ₹{amount} का रिफ़ंड कर दिया गया है।"],
  return_admin_approved:["एडमिन ने वापसी मंज़ूर की","एडमिन ने ऑर्डर #{id} की वापसी मंज़ूर की। डिलीवरी पार्टनर सामान लेकर आपकी दुकान पर आएगा।"],
  return_admin_rejected:["एडमिन ने वापसी अस्वीकार की","एडमिन ने ऑर्डर #{id} की वापसी अस्वीकार की। {note}"],
  return_issue:["वापसी पर ध्यान दें","ऑर्डर #{id} का वापसी सामान: {note}"],
  new_review:["नया रिव्यू","{name} ने {target} को {stars}★ रेटिंग दी।"],
  low_stock:["सामान खत्म होने वाला है", "{name} के सिर्फ़ {n} बचे हैं। जल्द स्टॉक भरें।"],
  out_of_stock:["सामान खत्म", "{name} खत्म हो गया है। स्टॉक भरने तक ऑर्डर नहीं लिए जा सकेंगे।"],
   back_in_stock:["फिर से उपलब्ध","{name} फिर से उपलब्ध है। जल्दी ऑर्डर करें, स्टॉक सीमित है।"],
  price_drop:["कीमत घटी","{name} अब ₹{to} का है (पहले ₹{from})। जल्दी ऑर्डर करें, कीमत बदल सकती है।"],
  issue_reported:["ऑर्डर में समस्या बताई गई","एक ग्राहक ने ऑर्डर #{id} में {kind} बताया है। देखने के लिए समस्याएँ खोलें।"],
  issue_escalated:["शिकायत एडमिन के पास गई","एक ग्राहक ने ऑर्डर #{id} की शिकायत एडमिन से दोबारा देखने को कहा है। फ़ैसले के लिए समस्याएँ खोलें।"],
  issue_accepted:["शिकायत मंज़ूर","ऑर्डर #{id} की आपकी शिकायत मंज़ूर हुई। आपका रिफ़ंड जल्द दर्ज किया जाएगा।"],
  issue_resolved:["समस्या हल हुई","ऑर्डर #{id} की आपकी शिकायत हल हो गई: {outcome}। {note}"],
  issue_rejected:["शिकायत मंज़ूर नहीं","ऑर्डर #{id} की आपकी शिकायत मंज़ूर नहीं हुई। {note}"],
  issue_refund_due:["रिफ़ंड दर्ज करना है","ऑर्डर #{id}: ₹{amount} तक का रिफ़ंड तय हुआ है। दर्ज करने के लिए समस्याएँ खोलें।"],
  issue_refunded:["रिफ़ंड दर्ज हुआ","ऑर्डर #{id} में आपकी बताई समस्या के लिए ₹{amount} का रिफ़ंड दर्ज कर दिया गया है।"],
  expiry_near:["जल्द एक्सपायर होने वाले उत्पाद","{n} उत्पाद {days} दिन में एक्सपायर होंगे: {names}। जल्दी बेचें, फ़्लैश सेल लगाएँ या हटा दें।"],
  expiry_expired:["एक्सपायर हो चुके उत्पाद","{n} उत्पाद एक्सपायर हो गए हैं और ग्राहकों को नहीं दिखते: {names}। इन्हें हटाएँ या नया स्टॉक आने पर तारीख बदलें।"],
  batch_expiring:["जल्द एक्सपायर होने वाले बैच","{n} बैच {days} दिन में एक्सपायर होंगे: {names}। पहले बेचें, फ़्लैश सेल लगाएँ या राइट-ऑफ़ तय करें।"],
  batch_expired:["बैच एक्सपायर होकर स्टॉक से हटे","{n} एक्सपायर बैच आपके स्टॉक से हटा दिए गए: {names}। बैच और एक्सपायरी देखें।"],
  points_earned:["रिवॉर्ड पॉइंट्स मिले","ऑर्डर #{id} पर आपको {n} पॉइंट्स मिले। चेकआउट पर इस्तेमाल करें।"],
  points_returned:["रिवॉर्ड पॉइंट्स वापस","ऑर्डर #{id} के {n} पॉइंट्स आपके खाते में वापस आ गए।"],
  doc_rejected:["दस्तावेज़ में सुधार चाहिए","आपका {doc} स्वीकार नहीं हुआ: {note} कृपया दोबारा अपलोड करें।"],
  partner_verified:["आप सत्यापित हो गए","आपके सभी दस्तावेज़ मंज़ूर हो गए हैं। अब आप डिलीवरी स्वीकार कर सकते हैं।"],
  payout_recorded:["भुगतान मिला","आपको ₹{amount} का भुगतान किया गया है। ऐप में कमाई देखें।"],
  fraud_alert:["संदिग्ध गतिविधि","{name}: {what}। जाँचने के लिए एडमिन पैनल में धोखाधड़ी अलर्ट खोलें।"],
  chat_message:["नया संदेश","{name} ने आपको संदेश भेजा है। जवाब देने के लिए चैट खोलें।"]
 }
};
// Document names in each language (for the "document needs attention" message)
const DOC_NAMES = {
 en:{id_proof:"ID proof",driving_license:"driving licence",vehicle_rc:"vehicle registration (RC)",selfie:"selfie photo",shop_license:"shop licence",fssai:"FSSAI licence",owner_id:"owner ID proof",shop_photo:"shop photo",gst:"GST certificate"},
 mr:{id_proof:"ओळखपत्र",driving_license:"ड्रायव्हिंग लायसन्स",vehicle_rc:"वाहन नोंदणी (RC)",selfie:"सेल्फी फोटो",shop_license:"दुकान परवाना",fssai:"FSSAI परवाना",owner_id:"मालकाचे ओळखपत्र",shop_photo:"दुकानाचा फोटो",gst:"GST प्रमाणपत्र"},
 hi:{id_proof:"पहचान पत्र",driving_license:"ड्राइविंग लाइसेंस",vehicle_rc:"वाहन पंजीकरण (RC)",selfie:"सेल्फ़ी फ़ोटो",shop_license:"दुकान लाइसेंस",fssai:"FSSAI लाइसेंस",owner_id:"मालिक का पहचान पत्र",shop_photo:"दुकान का फ़ोटो",gst:"GST प्रमाणपत्र"}
};
// Names used inside the problem-report messages (the kind of problem, and how it was sorted out)
const ISSUE_NAMES = {
 en:{kind:{missing_item:"a missing item",damaged:"a damaged product",wrong_item:"a wrong product",delayed:"a late delivery"},outcome:{replacement:"a replacement will be sent",refund:"a refund",apology:"the shop has said sorry"}},
 mr:{kind:{missing_item:"वस्तू कमी",damaged:"खराब झालेली वस्तू",wrong_item:"चुकीची वस्तू",delayed:"उशिरा डिलिव्हरी"},outcome:{replacement:"बदली वस्तू पाठवली जाईल",refund:"रिफंड",apology:"दुकानाने दिलगिरी व्यक्त केली"}},
 hi:{kind:{missing_item:"सामान कम",damaged:"खराब सामान",wrong_item:"गलत सामान",delayed:"देर से डिलीवरी"},outcome:{replacement:"बदला हुआ सामान भेजा जाएगा",refund:"रिफ़ंड",apology:"दुकान ने खेद जताया"}}
};

const FRAUD_NAMES = {
 en:{high_value:"unusually large order",unusual_size:"order much bigger than usual",new_account_big:"big order from a brand-new account",rapid_orders:"many orders in a short time",shared_address:"many accounts at one address",coupon_overuse:"coupon used again and again",coupon_cancel_loop:"coupon orders cancelled repeatedly",coupon_ring:"one coupon used by linked accounts",repeat_cancel:"repeated cancellations",refund_abuse:"repeated refund requests",duplicate_phone:"phone number shared by several accounts",failed_logins:"repeated failed sign-ins",handover_failed:"delivery OTP failed repeatedly"},
 mr:{high_value:"असामान्य मोठी ऑर्डर",unusual_size:"नेहमीपेक्षा खूप मोठी ऑर्डर",new_account_big:"अगदी नव्या खात्यावरून मोठी ऑर्डर",rapid_orders:"कमी वेळात अनेक ऑर्डर",shared_address:"एकाच पत्त्यावर अनेक खाती",coupon_overuse:"कूपनचा वारंवार वापर",coupon_cancel_loop:"कूपन ऑर्डर वारंवार रद्द",coupon_ring:"जोडलेल्या खात्यांकडून एकच कूपन",repeat_cancel:"वारंवार रद्द केलेल्या ऑर्डर",refund_abuse:"वारंवार रिफंड विनंत्या",duplicate_phone:"अनेक खात्यांवर एकच फोन नंबर",failed_logins:"वारंवार चुकीचे लॉगिन",handover_failed:"डिलिव्हरी OTP वारंवार चुकला"},
 hi:{high_value:"असामान्य रूप से बड़ा ऑर्डर",unusual_size:"सामान्य से बहुत बड़ा ऑर्डर",new_account_big:"बिल्कुल नए खाते से बड़ा ऑर्डर",rapid_orders:"कम समय में कई ऑर्डर",shared_address:"एक पते पर कई खाते",coupon_overuse:"कूपन का बार-बार इस्तेमाल",coupon_cancel_loop:"कूपन ऑर्डर बार-बार रद्द",coupon_ring:"जुड़े खातों से एक ही कूपन",repeat_cancel:"बार-बार ऑर्डर रद्द",refund_abuse:"बार-बार रिफ़ंड अनुरोध",duplicate_phone:"कई खातों पर एक ही फ़ोन नंबर",failed_logins:"बार-बार ग़लत लॉगिन",handover_failed:"डिलीवरी OTP बार-बार ग़लत"}
};
// Events that also go out by email and SMS/WhatsApp (the rest only show in the app bell)
const EXTERNAL = new Set(["new_order","pickup_request","accepted","out_for_delivery","delivered","cancelled","delivery_offer","delivery_batch","ready_for_pickup","delivery_otp","refund_approved","refund_rejected","return_approved","return_rejected","return_received","return_refunded","out_of_stock","back_in_stock","price_drop","issue_accepted","issue_resolved","issue_rejected","issue_refunded","batch_expiring","batch_expired","expiry_near","expiry_expired","doc_rejected","shop_verified","partner_verified","payout_recorded"]);

export const shortId = id => String(id).slice(-6).toUpperCase();
export function render(type, lang, params = {}) {
  const dict = T[lang] || T.en;
  const [title, body] = dict[type] || T.en[type] || [type, ""];
  if (params.issueKind) params = {...params, kind: (ISSUE_NAMES[lang] || ISSUE_NAMES.en).kind[params.issueKind] || params.issueKind};
  if (params.outcomeKind) params = {...params, outcome: (ISSUE_NAMES[lang] || ISSUE_NAMES.en).outcome[params.outcomeKind] || params.outcomeKind};
  if (params.fraudKind) params = {...params, what: (FRAUD_NAMES[lang] || FRAUD_NAMES.en)[params.fraudKind] || params.fraudKind};
  if (params.docKind) params = {...params, doc: (DOC_NAMES[lang] || DOC_NAMES.en)[params.docKind] || params.docKind};
  const fill = s => s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? "")).replace(/\s+/g, " ").trim();
  return { title: fill(title), body: fill(body) };
}

// Send one notification: always in the app, plus email and SMS/WhatsApp for the important events when the user allows it.
export async function notify(userId, type, params = {}, orderId = null) {
  const user = await User.findById(userId).select("name email phone notifyPrefs isActive");
  if (!user || user.isActive === false) return;
  const lang = user.notifyPrefs?.lang || "en";
  const {title, body} = render(type, lang, params);
  await Notification.create({user: user._id, type, title, body, order: orderId});
  if (!EXTERNAL.has(type)) return;
  const text = `ApnaKart: ${title}. ${body}`;
  if (user.email && user.notifyPrefs?.email !== false) {
    try { await sendMail({to: user.email, subject: `ApnaKart · ${title}`, text: `${body}\n\n— ApnaKart`}); }
    catch (e) { console.error("[notify] email failed:", e.message); }
  }
  if (user.phone && user.notifyPrefs?.sms !== false) {
    try { await sendText(user.phone, text); }
    catch (e) { console.error("[notify] sms/whatsapp failed:", e.message); }
  }
}
// Fire and forget: a slow or failing message provider must never block or break an order
export function notifyAsync(...args) {
  notify(...args).catch(e => console.error("[notify]", e.message));
}

// Tell the right people about an order event. `order` is the saved order document.
export function notifyOrder(order, event) {
  const id = shortId(order._id), oid = order._id;
  const vendors = [...new Set(order.items.map(i => String(i.vendor)))];
  switch (event) {
    case "placed":
      notifyAsync(order.customer, "placed", {id}, oid);
      vendors.forEach(v => notifyAsync(v, "new_order", {id}, oid));
      break;
    case "accepted":
      notifyAsync(order.customer, event, {id}, oid); break;
    case "packed":
      notifyAsync(order.customer, event, {id}, oid);
      if (!order.deliveryPartner) announceRequest(order);
      break;
    case "out_for_delivery":
      notifyAsync(order.customer, "out_for_delivery", {id, otp: order.deliveryOtp || ""}, oid); break;
    case "delivered":
      notifyAsync(order.customer, "delivered", {id}, oid); break;
    case "cancelled":
      // the person who cancelled already knows: customers tell the shops, shops/admin tell the customer
      if (order.cancelledBy !== "customer") notifyAsync(order.customer, "cancelled", {id, reason: order.cancelReason || ""}, oid);
      if (order.cancelledBy !== "vendor") vendors.forEach(v => notifyAsync(v, "cancelled_vendor", {id}, oid));
      break;
  }
}

// New delivery request: tell every verified, active partner (except those who already turned this order down)
// that a packed order is waiting. In-app only, so a busy pool never floods SMS / email.
export async function announceRequest(order) {
  try {
    const skip = new Set((order.declines || []).map(d => String(d.partner)));
    const partners = await User.find({role: "delivery", isApproved: true, isActive: true}).select("role isActive isApproved partner");
    for (const p of partners) {
      if (skip.has(String(p._id)) || !isVerifiedPartner(p) || !isAvailable(p)) continue;
      notifyAsync(p._id, "delivery_request", {id: shortId(order._id)}, order._id);
    }
  } catch (e) { console.error("[notify] announceRequest:", e.message); }
}
// Tell admins that a partner turned a delivery down (with the reason)
export async function notifyAdmins(type, params, orderId) {
  try {
    const admins = await User.find({role: "admin", isActive: true}).select("_id");
    admins.forEach(a => notifyAsync(a._id, type, params, orderId));
  } catch (e) { console.error("[notify] notifyAdmins:", e.message); }
}
