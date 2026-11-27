from __future__ import annotations

from app.core.models import KnowledgeDocument


SIMULATED_KNOWLEDGE_CORPUS: list[KnowledgeDocument] = [
    KnowledgeDocument(
        document_id="DOC-01",
        title="Nova City Flood Response & Deep-Water Triage Protocol",
        source="Simulated Reference Note SRN-FL-101 (Nova City Emergency Doctrine)",
        category="flood_response",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["flood", "water_rescue", "boat", "triage", "critical"],
        content=(
            "SIMULATED REFERENCE NOTE: During multi-district river surge flooding in Nova City, incidents "
            "located in deep inundation basins (water depth exceeding 1.5 meters, such as South Quay Marsh "
            "and Eastside Flood Basin) cannot be safely traversed by standard road ambulances or buses. "
            "Swiftwater boat units are scarce specialized assets and must be reserved strictly for water_rescue "
            "and submerged extraction priorities before being committed to road-accessible medium-severity calls. "
            "Standard heavy rescue squads or high-clearance road vans should handle dry-deck or shallow-water "
            "extractions whenever road corridors remain passable."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-02",
        title="Bridge Closure & Cross-River Detour Doctrine",
        source="Simulated Reference Note SRN-RT-204 (Nova City Logistics Handbook)",
        category="route_constraints",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["bridge", "B3", "B1", "detour", "routing", "harbor"],
        content=(
            "SIMULATED REFERENCE NOTE: Nova River separates Midtown Core from low-lying Harbor Ward via two "
            "vehicular spans: Central River Bridge B3 and North Causeway Bridge B1. Bridge B3 is low-profile "
            "and carries high scour risk during peak surge. If B3 becomes blocked or structurally compromised, "
            "road units in Midtown cannot cross directly to Harbor Ward and must immediately recalculate detours "
            "over North Causeway Bridge B1, or be replaced by Harbor-stationed units (Harbor Sub-Depot and "
            "Docklands staging) to minimize response latency."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-03",
        title="Shelter Capacity Accounting & Evacuee Diversion Guidelines",
        source="Simulated Reference Note SRN-SH-302 (Nova City Shelter Operations)",
        category="shelter_capacity",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["shelter", "capacity", "riverside", "docklands", "evacuation"],
        content=(
            "SIMULATED REFERENCE NOTE: Evacuation routing must perform cumulative bed-space accounting rather "
            "than simply targeting the nearest shelter node. Riverside Shelter in Harbor Ward has limited surge "
            "buffer and frequently nears 90-bed capacity early in flood events. Assigning multiple multi-family "
            "evacuations to a near-full shelter creates secondary bottlenecks and exposure risks. Planners must "
            "divert excess evacuees to Docklands Shelter (elevated Harbor pad) or Metro Civic Shelter in Midtown "
            "whenever remaining capacity falls below incoming group size."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-04",
        title="Critical Medical & Vulnerable Population Prioritization",
        source="Simulated Reference Note SRN-PR-115 (Simulated Triage Matrix)",
        category="incident_prioritization",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["priority", "als_trauma", "medical", "senior", "vulnerable", "critical"],
        content=(
            "SIMULATED REFERENCE NOTE: Life-safety triage prioritizes acute respiratory, cardiac, oxygen-dependent, "
            "and assisted-living populations above minor injuries. Advanced Life Support (ALS) trauma ambulances "
            "should not be tied up on low-severity sprain or screening requests when basic mobile medical clinics "
            "are available or when critical medical emergencies exist in senior care facilities such as St. Jude "
            "Senior Care. Priority inversion occurs whenever FIFO dispatch commits ALS assets to low-acuity calls."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-05",
        title="Evacuation Coordination for Mobility-Assisted Residents",
        source="Simulated Reference Note SRN-EV-210 (Accessibility & Evacuation SOP)",
        category="accessibility",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["evacuation", "accessibility", "mobility", "assisted", "shelter"],
        content=(
            "SIMULATED REFERENCE NOTE: Assisted living and mobility-limited evacuees require road-accessible "
            "shelter intake bays with ground-level unloading and reliable backup power. High-capacity evacuation "
            "buses and high-clearance vans must verify vehicle passenger capacity exceeds incident evacuee count "
            "and avoid routing through moderate-flooded canal intersections where vehicle stalling risk rises."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-06",
        title="Hazmat & Critical Infrastructure Flood Containment",
        source="Simulated Reference Note SRN-HZ-401 (Industrial & Substation Note)",
        category="operational_policies",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["hazmat", "substation", "port", "generator", "infrastructure"],
        content=(
            "SIMULATED REFERENCE NOTE: Rising floodwaters near Port Substation & Chemical Terminal require "
            "certified hazmat containment teams before river crest arrival to prevent chemical runoff into "
            "adjacent residential basins. Only hazmat-certified response units may be assigned to chemical leaks. "
            "Power-generation supply rigs should prioritize elevated water-pumping substations like West Reservoir "
            "to keep municipal water pressure intact."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-07",
        title="Resource Allocation Conflict Prevention & Double-Booking Guard",
        source="Simulated Reference Note SRN-RS-180 (Dispatch Integrity Rules)",
        category="resource_coordination",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["resource", "conflict", "double_booking", "allocation", "scarcity"],
        content=(
            "SIMULATED REFERENCE NOTE: A single response unit may hold at most one active or proposed incident "
            "assignment at any point in a planning cycle. Concurrent double-booking invalidates dispatch feasibility. "
            "When an active plan experiences a mid-operation disruption such as a bridge closure or shelter outage, "
            "unaffected active assignments should remain active while invalidated assignments enter replanning "
            "and await fresh human approval."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-08",
        title="Human-in-the-Loop Dispatch Governance Policy",
        source="Simulated Reference Note SRN-GV-050 (Simulated Command Oversight)",
        category="emergency_coordination",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["approval", "human", "governance", "replan", "proposed", "active"],
        content=(
            "SIMULATED REFERENCE NOTE: Automated multi-agent plans must always enter PROPOSED status with a full "
            "100-point rubric evaluation and explicit critique disclosure prior to simulated activation. Every "
            "subsequent replan triggered by infrastructure disruptions resets modified or newly proposed plans to "
            "PROPOSED status and requires explicit human operator re-approval before simulated unit dispatch."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-09",
        title="Simulated Public Advisory & Internal Briefing Standards",
        source="Simulated Reference Note SRN-CM-310 (Simulated Comms Policy)",
        category="public_communication",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["communication", "briefing", "public", "advisory", "uncertainty"],
        content=(
            "SIMULATED REFERENCE NOTE: All public evacuation advisories and internal operations briefings generated "
            "in Sentinel are strictly simulated artifacts and must clearly separate verified graph/tool observations "
            "from agent recommendations and uncertainty notes. Advisories for Harbor Ward residents must specify "
            "open shelter intake centers (Docklands or Metro Civic) and warn against crossing closed spans like B3."
        ),
    ),
    KnowledgeDocument(
        document_id="DOC-10",
        title="South Floodway Boat-Only Navigation Rules",
        source="Simulated Reference Note SRN-NAV-275 (Watercraft Corridor Policy)",
        category="route_constraints",
        source_type="SIMULATED_REFERENCE_NOTE",
        tags=["floodway", "boat_only", "south_quay", "canal", "navigation"],
        content=(
            "SIMULATED REFERENCE NOTE: The South Floodway Channel linking Canal Floodgate Junction (N15) and "
            "South Quay Marsh (N25) is permanently submerged under surge conditions and tagged flooded_boat_only. "
            "Road ambulances and buses are strictly prohibited from traversing boat-only edges, whereas swiftwater "
            "boats may navigate the channel directly for rapid access to South Quay Marsh."
        ),
    ),
]
