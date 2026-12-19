export default function TitleBar() {
  return (
    <div className="pointer-events-none absolute left-5 top-5 select-none sm:left-7 sm:top-6">
      <div className="flex items-center gap-2.5">
        <span className="h-4 w-[3px] rounded-full bg-red-600" />
        <h1 className="text-[14px] font-semibold tracking-[0.02em] text-zinc-100">2027 F1 Car</h1>
      </div>
    </div>
  );
}
