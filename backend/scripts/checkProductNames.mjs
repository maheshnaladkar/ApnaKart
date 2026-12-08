// Checks for multilingual product names (no database, no internet): npm run test:names
import {translateLocal,resolveNames,providedNames,DICTIONARY_SIZE} from "../src/utils/productNames.js";
let failed=0;
const eq=(name,got,want)=>{const ok=JSON.stringify(got)===JSON.stringify(want);if(!ok)failed++;console.log(ok?"PASS":"FAIL",name,ok?"":`got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);};
const T=n=>translateLocal(n);
eq("sugar in three languages",T("sugar"),{en:"sugar",mr:"साखर",hi:"चीनी"});
eq("capital letters and spaces do not matter",T("  SUGAR "),{en:"SUGAR",mr:"साखर",hi:"चीनी"});
eq("typed in Marathi",T("साखर"),{en:"Sugar",mr:"साखर",hi:"चीनी"});
eq("typed in Hindi",T("चीनी"),{en:"Sugar",mr:"साखर",hi:"चीनी"});
eq("two-word item",T("Toor Dal"),{en:"Toor Dal",mr:"तूर डाळ",hi:"अरहर दाल"});
eq("brand kept as typed",T("Tata Salt"),{en:"Tata Salt",mr:"Tata मीठ",hi:"Tata नमक"});
eq("plural spelling is known",T("Tomatoes"),{en:"Tomatoes",mr:"टोमॅटो",hi:"टमाटर"});
eq("longest phrase wins (rice flour, not rice)",T("Rice Flour").mr,"तांदळाचे पीठ");
eq("unknown item stays empty",T("xyz widget"),{en:"",mr:"",hi:""});
eq("empty input",T(""),{en:"",mr:"",hi:""});
eq("names given in the form form win",(await resolveNames("sugar",{mr:"खडीसाखर"})).mr,"खडीसाखर");
eq("blanks are filled in",(await resolveNames("sugar",{mr:"खडीसाखर"})).hi,"चीनी");
eq("unknown name with nothing given stays empty",await resolveNames("xyz widget",{}),{en:"",mr:"",hi:""});
eq("form fields",providedNames({nameEn:"a",nameMr:"b",nameHi:"c"}),{en:"a",mr:"b",hi:"c"});
eq("dictionary has a good number of items",DICTIONARY_SIZE>=150,true);
// every dictionary entry has all three languages
import fs from "fs";
const src=fs.readFileSync(new URL("../src/utils/productNames.js",import.meta.url),"utf8");
const lines=src.split("const RAW = `")[1].split("`;")[0].trim().split("\n");
eq("every line has English | Marathi | Hindi",lines.filter(l=>l.split("|").length!==3||l.split("|").some(x=>!x.trim())),[]);
const keys=lines.flatMap(l=>l.split("|")[0].split("/").map(x=>x.trim().toLowerCase()));
eq("no English word listed twice",keys.filter((k,i)=>keys.indexOf(k)!==i),[]);
if(failed){console.log(failed+" check(s) failed");process.exit(1);} console.log("All product name checks passed");
