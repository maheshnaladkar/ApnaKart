import {cleanText,canStart,sideOf,unreadField,otherSide,preview,present,MAX_TEXT} from "../src/utils/chat.js";
let fails=0; const eq=(n,a,b)=>{ const ok=JSON.stringify(a)===JSON.stringify(b); console.log((ok?"PASS ":"FAIL ")+n+(ok?"":`  got ${JSON.stringify(a)} want ${JSON.stringify(b)}`)); if(!ok) fails++; };

// who may start a chat
eq("customer -> shop",canStart("customer","vendor"),true);
eq("customer -> admin",canStart("customer","admin"),true);
eq("vendor -> admin",canStart("vendor","admin"),true);
eq("delivery -> admin",canStart("delivery","admin"),true);
eq("vendor -> shop is not allowed",canStart("vendor","vendor"),false);
eq("delivery -> shop is not allowed",canStart("delivery","vendor"),false);
eq("admin starts nothing",[canStart("admin","vendor"),canStart("admin","admin")],[false,false]);
eq("unknown peer",canStart("customer","delivery"),false);

// message text
eq("trims",cleanText("  hi  "),"hi");
eq("empty / null / undefined",[cleanText(""),cleanText(null),cleanText(undefined)],["","",""]);
eq("long text is cut",cleanText("a".repeat(MAX_TEXT+50)).length,MAX_TEXT);
eq("too many blank lines are squeezed",cleanText("a\n\n\n\n\nb"),"a\n\nb");
eq("windows line breaks",cleanText("a\r\nb"),"a\nb");
eq("Hindi / Marathi text is kept",cleanText(" दूध चाहिए "),"दूध चाहिए");

// sides
const cust={_id:"c1",role:"customer"}, cust2={_id:"c2",role:"customer"}, shop={_id:"v1",role:"vendor"}, shop2={_id:"v2",role:"vendor"}, adm={_id:"a1",role:"admin"}, adm2={_id:"a2",role:"admin"};
const shopChat={_id:"x1",owner:"c1",peerRole:"vendor",vendor:"v1"};
const supportChat={_id:"x2",owner:"c1",peerRole:"admin",vendor:null};
const vendorSupport={_id:"x3",owner:"v1",peerRole:"admin",vendor:null};
eq("customer owns the shop chat",sideOf(shopChat,cust),"owner");
eq("the shop is the peer",sideOf(shopChat,shop),"peer");
eq("another customer is locked out",sideOf(shopChat,cust2),null);
eq("another shop is locked out",sideOf(shopChat,shop2),null);
eq("Admin cannot read private shop chats",sideOf(shopChat,adm),null);
eq("any admin can answer support",[sideOf(supportChat,adm),sideOf(supportChat,adm2)],["peer","peer"]);
eq("owner of a support chat",sideOf(supportChat,cust),"owner");
eq("a shop cannot read a customer's support chat",sideOf(supportChat,shop),null);
eq("a vendor can ask Admin for help",sideOf(vendorSupport,shop),"owner");
eq("populated documents work too",sideOf({owner:{_id:"c1"},peerRole:"vendor",vendor:{_id:"v1"}},shop),"peer");
eq("a vendor id match is not enough without the vendor role",sideOf(shopChat,{_id:"v1",role:"customer"}),null);
eq("missing conversation or user",[sideOf(null,cust),sideOf(shopChat,null)],[null,null]);

// unread bookkeeping
eq("unread field per side",[unreadField("owner"),unreadField("peer")],["unreadOwner","unreadPeer"]);
eq("other side",[otherSide("owner"),otherSide("peer")],["peer","owner"]);
eq("preview shortens",preview("a".repeat(100),10),"aaaaaaaaa…");
eq("preview flattens line breaks",preview("a\n\nb  c"),"a b c");

// how a conversation looks to each person
const full={_id:"x1",owner:{_id:"c1",name:"Asha",role:"customer"},peerRole:"vendor",vendor:{_id:"v1",name:"Raj",shopName:"Raj Mart"},unreadOwner:0,unreadPeer:3,lastText:"hello",lastFrom:"owner"};
const forShop=present(full,shop), forCust=present(full,cust);
eq("shop sees the customer's name",forShop.other,{role:"customer",name:"Asha"});
eq("customer sees the shop name",forCust.other,{role:"vendor",name:"Raj Mart"});
eq("unread is counted for my side only",[forShop.unread,forCust.unread],[3,0]);
eq("kind",[forShop.kind,present(supportChat,cust).kind],["shop","support"]);
eq("support: owner sees the admin side without a person's name",present({...supportChat,owner:{_id:"c1",name:"Asha",role:"customer"}},cust).other,{role:"admin",name:""});
eq("support: admin sees who asked",present({...supportChat,owner:{_id:"c1",name:"Asha",role:"customer"}},adm).other,{role:"customer",name:"Asha"});
eq("strangers get nothing",present(full,cust2),null);

if(fails){ console.log(`\n${fails} FAILED`); process.exit(1); } else console.log("\nAll chat checks passed");
