import parts from '../data/parts.json';

export default function TitleBar() {
  return (
    <div className="pointer-events-none absolute left-5 top-5 select-none sm:left-7 sm:top-6">
      <div className="flex items-center gap-2.5">
        <span className="h-4 w-[3px] rounded-full bg-red-600" />
        <h1 className="text-[13px] font-semibold tracking-[0.02em] text-zinc-100">
          2027 F1 Car <span className="font-normal text-zinc-500">—</span>{' '}
          <span className="font-normal text-zinc-300">Technical Visual Guide</span>
        </h1>
      </div>
      <p className="mt-1.5 pl-[13px] text-[10.5px] uppercase tracking-[0.16em] text-zinc-500">
        {parts.regulationSource}
      </p>
    </div>
  );
}
