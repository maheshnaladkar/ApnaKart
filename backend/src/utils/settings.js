import Settings from "../models/Settings.js";
import {BATCH_DEFAULTS} from "./batching.js";
const FIELDS=["baseFee","extraShopFee","freeAbove","slotCapacity","leadMinutes","batchMaxOrders","batchMaxDropKm","batchSlotGapMin"];
export const DEFAULTS={baseFee:30,extraShopFee:15,freeAbove:500,slotCapacity:0,leadMinutes:60,...BATCH_DEFAULTS};
export async function getDelivery(){
 const doc=await Settings.findOne({key:"delivery"}).lean();
 const out={...DEFAULTS};
 if(doc) for(const f of FIELDS) if(typeof doc[f]==="number") out[f]=doc[f];
 return out;
}
export {FIELDS};
