"use client";

import { useMemo } from "react";
import { computeSelectedRiskIndicators } from "@/lib/selected-risk-indicators.mjs";
import type { Observation } from "@/lib/contracts";

type Props={selected:Observation;observations:Observation[]};

function show(value:number|null){
  return value===null?"Unavailable":String(value)+(value===0?"":"");
}

export default function SelectedRiskPanel({selected,observations}:Props){
 const snapshot=useMemo(()=>{
  const records=observations.map(item=>({
   id:item.id,title:item.title,sourceName:item.source,timestamp:item.observedAt??undefined,
   coordinates:{lat:item.latitude,lng:item.longitude},
   epistemicTier:"source-reported"
  }));
  return computeSelectedRiskIndicators({
   selectedItem:{kind:"event",id:selected.id},
   events:records,signals:[],radiusKm:250
  });
 },[selected,observations]);
 if(!snapshot)return <div className="risk-panel"><strong>Risk indicators unavailable</strong><p>The selected source record could not be resolved in the current sample.</p></div>;
 const entries=[
  ["Escalation index",snapshot.indicators.escalation],
  ["Fragility index",snapshot.indicators.fragility],
  ["Misinformation velocity",snapshot.indicators.misinformation],
  ["Influence index",snapshot.indicators.influence],
  ["Nearby source records (250 km)",snapshot.indicators.density]
 ] as const;
 return <div className="risk-panel">
  <div className="risk-title"><strong>Selected-event indicators</strong><span>250 km radius</span></div>
  <div className="risk-grid">
   {entries.map(([label,value])=><div key={label}><small>{label}</small><strong>{show(value)}</strong></div>)}
  </div>
  <p>These are bounded indicators over the selected workspace record. Missing inputs remain unavailable; nearby count measures other returned records, not physical incident density. No calibrated probability is produced.</p>
 </div>;
}
