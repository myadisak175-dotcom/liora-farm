// Freestanding inserts. Local +Z faces out, centre of threshold or sill at (0,0,0).
import {builder,V} from './kit-mesh.js?v=1';
import {sample} from '../src/ashlar-layout.mjs';
export const doors={
 oakArch:'ไม้โค้งมน',farmDoor:'ไม้สี่เหลี่ยม',twinDoor:'ไม้บานคู่',ironDoor:'ไม้เสริมเหล็ก',
 dutchDoor:'ครึ่งบานบน–ล่าง',cafeDoor:'กระจกกรอบไม้',spireDoor:'โค้งสูง',burrow:'ไม้กลมแฟนตาซี'
};
export const windows={
 fanlight:'โค้งครึ่งวงกลม',casement:'ไม้บานเดี่ยว',twinLight:'บานคู่',lattice:'กระจกข้าวหลามตัด',
 porthole:'วงกลมห้องใต้หลังคา',boxBay:'มุขยื่นทรงเหลี่ยม',lancet:'โค้งสูงโกธิก',display:'กระจกหน้าร้าน'
};
export const trim={
 openSlats:'บานเกล็ดเปิด',closedSlats:'บานเกล็ดปิด',halfSlats:'บานไม้ครึ่งเปิด',archStone:'วงกบหิน',
 archOak:'วงกบไม้',hood:'กันสาดไม้เล็ก',hangingBox:'กระบะดอกไม้แขวน',sill:'ขอบหน้าต่างหิน'
};
export const inserts={...doors,...windows,...trim};
export const finishes={oak:'โอ๊ก',walnut:'วอลนัต',sage:'เขียวเสจ',sea:'ฟ้าทะเล',berry:'แดงอิฐ'};
