// Independent timber frame pieces on the same grid as the six house roofs.
// Dimensions in metres. Post pivots sit on their base, beam pivots at midspan.
import {builder,V,W} from './kit-mesh.js?v=1';
import {pitch,plate,plans} from './kit-roofs.js?v=4';
import {sample} from '../src/ashlar-layout.mjs';

export const frameParts={
 stonePier:'ตอม่อหิน',oakPost:'เสาชั้นล่าง',loftPost:'เสาชั้นบน',hutPost:'เสาบ้านชั้นเดียว',
 girder:'คานเต็มช่อง',halfGirder:'คานครึ่งช่อง',tieBeam:'ขื่อสองช่อง',joists:'ชุดตงพื้น',
 oakDeck:'พื้นไม้เต็มช่อง',halfDeck:'พื้นไม้ครึ่งช่อง',archBrace:'ค้ำหัวเสาโค้ง',xBrace:'ค้ำผนังไขว้',
 highTruss:'โครงจั่วสูง',lowTruss:'โครงจั่วเตี้ย'
};
