import {planPoint as p,UPPER_PLAN_X_OFFSET} from './site-data';
export type Place='fireside'|'stargaze'|'living'|'dining'|'kitchen'|'pool'|'court'|'entrance'|'lane'|'bedroom'|'guest'|'gardenBedroom'|'yoga'|'wellness'|'kid1'|'kid2'|'gallery'|'guestStudy'|'kitchenette';
const at=(x:number,z:number,h:number):[number,number,number]=>{const [a,b]=p(x,z);return [a,h,b];};
const upper=(x:number,z:number,h:number):[number,number,number]=>{const [a,b]=p(x,z);return [a+UPPER_PLAN_X_OFFSET,h,b];};
/** Eye-level places; exposure follows how much sky each spot sees (lighting.ts, roomExposure). */
export const places:Record<Place,{label:string;short:string;position:[number,number,number];target:[number,number,number];photo?:string;caption:string}>={
 fireside:{label:'By the fire',short:'Hearth',position:[1.05,1.44,6.27],target:[-.055,1.04,9.15],caption:'Family room · facing the south windows'},
 stargaze:{label:'Under the stars',short:'Sky',position:[6,1.65,15.7],target:[6,9.5,24.4],caption:'By the pool · looking south'},
 lane:{label:'At the curbside',short:'Curbside',position:[-43,1.65,-2.5],target:[-22,3,2],photo:'IMG_1627.jpg',caption:'Street level · across the front wall to the house'},
 entrance:{label:'Along the entrance walk',short:'Entrance',position:[-25,1.65,-2.21],target:[-14,1.4,1.1],photo:'F92D9025-5B99-4FAF-9BAE-ECC47E3D555A_1_105_c.jpg',caption:'Standing height · approaching the front door'},
 pool:{label:'Under the courtyard eaves',short:'Eaves',position:[-12,1.65,5.7],target:[-9,1.3,20],photo:'207644AC-3AC6-42D5-86F7-98FFC7A242DC_1_105_c.jpg',caption:'Standing height · looking toward the pool'},
 court:{label:'In the courtyard',short:'Courtyard',position:[-7.5,1.65,11],target:[-17,1.4,9],photo:'FDE39D63-B192-4A7E-A16B-886A2F38F0A6_1_105_c.jpg',caption:'Standing height · across the lawn to the loggia'},
 living:{label:'In the family room',short:'Family room',position:at(991,727,1.65),target:at(1190,810,1.4),photo:'IMG_1457.jpg',caption:'Standing height · looking toward the garden'},
 dining:{label:'By the dining table',short:'Dining',position:at(1090,628,1.65),target:at(1230,590,1.2),photo:'94D23FDE-62F0-49DF-8A1F-A4C216E61825_1_105_c.jpg',caption:'Standing height · across the table to the east window'},
 kitchen:{label:'Morning in the kitchen',short:'Kitchen',position:at(919,354,1.65),target:at(735,260,1.35),photo:'A3DBBB95-78B2-4B2E-B973-6D22C9FC98CE_4_5005_c.jpg',caption:'Standing height · looking northwest'},
 bedroom:{label:'The master bedroom',short:'Master bedroom',position:upper(1165,700,4.72),target:upper(1115,873,4.2),photo:'604A85F7-1750-41C0-B9F4-5B09375CB119_1_105_c.jpg',caption:'Standing height · looking toward the south gable'},
 guest:{label:'The guest bedroom',short:'Guest bedroom',position:upper(305,1185,4.75),target:upper(285,960,4.3),photo:'IMG_1609.jpg',caption:'Standing height · from the gable window toward the door'},
 gardenBedroom:{label:'The garden bedroom',short:'Bedroom',position:at(1085,381,1.65),target:at(1116,257,1.4),caption:'Standing height · from the hall door toward the bed'},
 yoga:{label:'The yoga room',short:'Yoga room',position:at(180,918,1.65),target:at(326,850,1.3),caption:'Guest wing · standing height · looking east to the garden door'},
 wellness:{label:'The wellness room',short:'Wellness',position:at(283,1167,1.65),target:at(146,1030,1.3),caption:'Guest wing · standing height · toward the fireplace and sauna'},
 kid1:{label:"The first children's room",short:"Kid's room 1",position:upper(996,312,4.72),target:upper(940,180,4.3),caption:'Standing height · toward the north gable window'},
 kid2:{label:"The second children's room",short:"Kid's room 2",position:upper(1150,312,4.72),target:upper(1190,190,4.3),caption:'Standing height · toward the north gable window'},
 gallery:{label:'The gallery',short:'Gallery',position:upper(1133,438,4.72),target:upper(1013,566,3.6),caption:'Standing height · across the open hall to the stair'},
 guestStudy:{label:'The guest study',short:'Guest study',position:upper(318,755,4.75),target:upper(283,584,4.3),caption:'Guest wing · standing height · looking north'},
 kitchenette:{label:'The guest kitchenette',short:'Kitchenette',position:upper(292,927,4.75),target:upper(300,798,4.3),caption:'Guest wing · standing height · looking north'},
};
export type CaptureState={
 breeze:boolean;sound:boolean;render:'idle'|'preparing'|'refining'|'panorama';samples:number;
 busy:boolean;recording:boolean;maximum:boolean;message:string;
};
export const initialCapture:CaptureState={breeze:false,sound:false,render:'idle',samples:0,busy:false,recording:false,maximum:false,message:''};
