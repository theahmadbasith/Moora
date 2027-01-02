/** Alas berkabut di belakang status bar dan navbar perangkat, supaya isi yang tergulir tidak tampak di baliknya. */
export default function SystemBars() {
  return (
    <div aria-hidden="true" className="print:hidden">
      <span className="sys-bar inset-x-0 top-0 h-[--sat]" />
      <span className="sys-bar inset-x-0 bottom-0 h-[--sab]" />
      <span className="sys-bar inset-y-0 left-0 w-[--sal]" />
      <span className="sys-bar inset-y-0 right-0 w-[--sar]" />
    </div>
  );
}
