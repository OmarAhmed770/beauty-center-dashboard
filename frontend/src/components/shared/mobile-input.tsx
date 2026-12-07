import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Input } from "@/components/ui/input";
import { cleanMobile } from "@/lib/egyptian-mobile";

// Normalize a formatted paste before the browser's maxlength can truncate the last digits.
export const MobileInput = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<"input">>((props, ref) =>
  <Input {...props} ref={ref} type="tel" inputMode="numeric" maxLength={11} dir="ltr" onChange={event => {
    event.currentTarget.value = cleanMobile(event.currentTarget.value);
    props.onChange?.(event);
  }} onPaste={event => {
    event.preventDefault();
    const el=event.currentTarget, start=el.selectionStart ?? 0, end=el.selectionEnd ?? el.value.length;
    const next=cleanMobile(el.value.slice(0,start)+event.clipboardData.getData("text")+el.value.slice(end));
    if(next.length>11) { // Report the invalid paste instead of accepting a truncated phone.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(el,next);
    } else { el.setRangeText(next,0,el.value.length,"end"); }
    el.dispatchEvent(new Event("input",{bubbles:true}));
  }} />);
