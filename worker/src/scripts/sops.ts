import type { Department, Severity } from "@civic/shared";

export interface SeedSop {
  id: string; title: string; department: Department; baseSeverity: Severity; slaHours: number; content: string;
}

/** Illustrative procedures. Replace with your municipality's approved SOPs before real use. */
export const SOPS: SeedSop[] = [
  { id: "SOP-RD-001", title: "Pothole and road surface repair", department: "ROADS", baseSeverity: "MEDIUM", slaHours: 72,
    content: "Applies to potholes, craters, broken asphalt, road cave-ins and damaged footpaths.\n\nPlace warning cones around any pothole deeper than 5 cm. Potholes on arterial roads, near schools or hospitals, or that have caused an accident or injury are HIGH and must be patched within 24 hours.\n\nA road collapse or sinkhole is CRITICAL: barricade immediately and notify the traffic police." },
  { id: "SOP-WS-002", title: "Water main leak or pipe burst", department: "WATER_SUPPLY", baseSeverity: "HIGH", slaHours: 24,
    content: "Applies to leaking or burst water pipes, water gushing onto the road, low pressure or no water supply.\n\nDispatch a valve operator to isolate the affected section. A burst main that floods a road or homes must be isolated within 4 hours.\n\nArrange tanker supply if households are without water for more than 12 hours." },
  { id: "SOP-WS-003", title: "Contaminated drinking water", department: "WATER_SUPPLY", baseSeverity: "CRITICAL", slaHours: 4,
    content: "Applies to dirty, discoloured, foul-smelling tap water or suspected sewage mixing with drinking water, and reports of illness.\n\nIssue a do-not-drink advisory, collect samples for testing, flush the line and supply tanker water until results are clear. Notify public health officers." },
  { id: "SOP-SD-004", title: "Sewer overflow, blocked drain and open manhole", department: "SEWERAGE_DRAINAGE", baseSeverity: "HIGH", slaHours: 24,
    content: "Applies to sewage overflow, blocked or choked drains, waterlogging, flooding after rain and damaged manhole covers.\n\nAn open or missing manhole cover is CRITICAL: barricade within 1 hour and replace the cover within 4 hours.\n\nDesilt blocked drains with a jetting machine. Never allow manual entry into sewers." },
  { id: "SOP-SN-005", title: "Garbage accumulation and missed collection", department: "SANITATION", baseSeverity: "LOW", slaHours: 72,
    content: "Applies to uncollected garbage, overflowing bins, litter, illegal dumping and burning of waste.\n\nSchedule a collection vehicle. Garbage next to schools, hospitals or food markets is MEDIUM. Burning waste must be extinguished the same day. Record repeat dumping spots for enforcement." },
  { id: "SOP-EL-006", title: "Streetlight outage", department: "ELECTRICAL", baseSeverity: "LOW", slaHours: 168,
    content: "Applies to streetlights or lamps that are off, flickering, dim or on during the day.\n\nCheck the lamp, photocell and feeder. A dark stretch of three or more consecutive streetlights, or an outage on a pedestrian crossing, is MEDIUM and must be fixed within 72 hours." },
  { id: "SOP-EL-007", title: "Exposed or fallen electrical wires", department: "ELECTRICAL", baseSeverity: "CRITICAL", slaHours: 4,
    content: "Applies to live wires, snapped power cables, sparking poles, open junction boxes and electric shock risk.\n\nDe-energise the feeder immediately, cordon off a 10 metre radius and dispatch a line crew. Coordinate with the electricity distribution company. Do not touch poles in standing water." },
  { id: "SOP-PH-008", title: "Fallen trees and dangerous branches", department: "PARKS_HORTICULTURE", baseSeverity: "MEDIUM", slaHours: 72,
    content: "Applies to fallen trees, hanging or broken branches and trees leaning after a storm.\n\nA tree blocking a road or resting on a building is HIGH. A tree entangled with electric wires is CRITICAL and needs the electricity crew before any cutting. Pruning of protected species needs forest officer approval." },
  { id: "SOP-HE-009", title: "Stray animals and public health hazards", department: "PUBLIC_HEALTH", baseSeverity: "MEDIUM", slaHours: 72,
    content: "Applies to stray dog packs, animal bites, dead animals, mosquito breeding and stagnant water.\n\nA reported bite or a suspected rabid dog is HIGH: inform the veterinary team the same day and direct the victim to anti-rabies treatment. Remove carcasses within 24 hours. Fog mosquito breeding sites." },
  { id: "SOP-TR-010", title: "Traffic signals, signage and obstructions", department: "TRAFFIC", baseSeverity: "HIGH", slaHours: 24,
    content: "Applies to traffic signals not working, damaged road signs, faded zebra crossings, illegal parking and encroachments obstructing traffic.\n\nA failed signal at a busy junction needs a police marshal until repaired. Faded markings and damaged signs are MEDIUM, to be fixed within 72 hours." },
];
