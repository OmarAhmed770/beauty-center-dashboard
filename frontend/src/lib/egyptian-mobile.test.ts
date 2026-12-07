import { expect, it } from "vitest";
import { validMobile, cleanMobile } from "./egyptian-mobile";
it("accepts only local Egyptian mobile numbers",()=>{
  for(const p of ["010","011","012","015"]) expect(validMobile(p+"12345678")).toBe(true);
  for(const s of ["012","01312345678","01412345678","01612345678","010123456789","1012345678","+201012345678","201012345678","00101234567","02123456789"]) expect(validMobile(s)).toBe(false);
  expect(cleanMobile("٠١٠ ١٢٣٤-٥٦٧٨")).toBe("01012345678");
  expect(validMobile("")).toBe(true); expect(validMobile("",true)).toBe(false);
});
