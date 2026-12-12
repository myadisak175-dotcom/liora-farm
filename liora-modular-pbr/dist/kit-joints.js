// Individual roof connectors and shared valley profile. Dimensions in metres.
import {V,W} from './kit-mesh.js?v=1';
export const joints={
 ridgeX:'ข้อต่อสันสี่ทาง X',hipCap:'ครอบตะเข้สันเฉียง',ridgeEnd:'ฝาปิดปลายสัน',
 valleyShort:'รางตะเข้สั้น',valleyLong:'รางตะเข้ยาว',
 stepJoin:'ข้อต่อสันต่างระดับ',pitchJoin:'ข้อต่อเปลี่ยนความชัน'
};
export const cut=.16*Math.SQRT2;
export const lengths={valleyShort:.5,valley:1,valleyLong:1.5};
