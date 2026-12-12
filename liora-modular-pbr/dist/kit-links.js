// Bridge runs follow X. The origin is the centre of the walk surface.
// Free-standing arches and columns use their foot instead. Local +Z faces the street.
import {builder,V,W} from './kit-mesh.js?v=1';
import {sample} from '../src/ashlar-layout.mjs';
export const linkParts={
 cityArch:'ซุ้มหินประตูเมือง',arcade:'ซุ้มหินต่อแถว',archPier:'เสาหินหัวบัว',
 viaduct:'สะพานหินโค้งสูง',brook:'สะพานหินข้ามลำธาร',oakSpan:'สะพานไม้คานโค้ง',
 plankBay:'พื้นสะพานไม้ต่อช่วง',gallery:'ระเบียงไม้ค้ำโค้ง',turnDeck:'ระเบียงเลี้ยวมุม',
 verandaRail:'ราวไม้ลายโค้ง',parapet:'ราวหินเจาะช่อง',galleryBent:'โครงเสาคู่รับหลังคา',
 galleryRoof:'หลังคาทางเดิน',passage:'ช่องทางเข้าชั้นสอง',lampPost:'เสาโคมสะพาน',
 galleryBrace:'คานค้ำสะพานคู่'
};
export const links={
 skyway:'สะพานไม้เชื่อมอาคาร',archway:'ทางเชื่อมบนซุ้มหิน',loggia:'ระเบียงมีหลังคา',
 balcony:'สะพานเชื่อมระเบียง',arcades:'ระเบียงบนแนวซุ้มหิน',stream:'สะพานข้ามลำธาร'
};
