from __future__ import annotations

import heapq
from typing import Iterable, Optional

from app.core.models import CityGraph, GraphEdge, RouteResult, TransportMode


def _edge_is_traversable(
    edge: GraphEdge,
    mode: TransportMode,
    avoid_edges: set[str],
    avoid_bridges: set[str],
) -> bool:
    if edge.id in avoid_edges:
        return False
    if edge.bridge_id and edge.bridge_id in avoid_bridges:
        return False
    if edge.status == "blocked":
        return False
    if edge.status == "flooded_boat_only" and mode != "boat":
        return False
    if mode not in edge.allowed_modes:
        return False
    return True


def calculate_route(
    graph: CityGraph,
    from_node: str,
    to_node: str,
    transport_mode: TransportMode = "road",
    avoid_edges: Optional[Iterable[str]] = None,
    avoid_bridges: Optional[Iterable[str]] = None,
) -> RouteResult:
    """Compute shortest feasible path over Nova City graph using Dijkstra."""
    node_ids = {n.id for n in graph.nodes}
    if from_node not in node_ids or to_node not in node_ids:
        return RouteResult(
            from_node=from_node,
            to_node=to_node,
            feasible=False,
            mode=transport_mode,
            reason=f"Unknown graph node(s): {from_node} -> {to_node}",
        )

    if from_node == to_node:
        return RouteResult(
            from_node=from_node,
            to_node=to_node,
            path=[from_node],
            edge_ids=[],
            total_cost=0.0,
            feasible=True,
            uses_bridges=[],
            mode=transport_mode,
            reason="Already at destination node.",
        )

    avoid_edge_set = set(avoid_edges or ())
    avoid_bridge_set = set(avoid_bridges or ())

    adj: dict[str, list[tuple[str, GraphEdge]]] = {nid: [] for nid in node_ids}
    for edge in graph.edges:
        if _edge_is_traversable(edge, transport_mode, avoid_edge_set, avoid_bridge_set):
            adj[edge.source].append((edge.target, edge))
            adj[edge.target].append((edge.source, edge))

    # Dijkstra: (cost, node_id)
    dist: dict[str, float] = {from_node: 0.0}
    prev_node: dict[str, str] = {}
    prev_edge: dict[str, GraphEdge] = {}
    pq: list[tuple[float, str]] = [(0.0, from_node)]
    visited: set[str] = set()

    while pq:
        cur_cost, u = heapq.heappop(pq)
        if u in visited:
            continue
        visited.add(u)
        if u == to_node:
            break
        for v, edge in adj.get(u, []):
            if v in visited:
                continue
            cand = cur_cost + edge.cost
            if cand < dist.get(v, float("inf")):
                dist[v] = cand
                prev_node[v] = u
                prev_edge[v] = edge
                heapq.heappush(pq, (cand, v))

    if to_node not in dist:
        blocked_bridges = [
            e.bridge_id
            for e in graph.edges
            if e.is_bridge and e.status == "blocked" and e.bridge_id
        ]
        detail = (
            f" (blocked bridges: {', '.join(blocked_bridges)})"
            if blocked_bridges
            else ""
        )
        return RouteResult(
            from_node=from_node,
            to_node=to_node,
            feasible=False,
            mode=transport_mode,
            reason=f"No feasible {transport_mode} path from {from_node} to {to_node}{detail}.",
        )

    path: list[str] = []
    edge_ids: list[str] = []
    bridges: list[str] = []
    cur = to_node
    while cur != from_node:
        path.append(cur)
        edge = prev_edge[cur]
        edge_ids.append(edge.id)
        if edge.is_bridge and edge.bridge_id and edge.bridge_id not in bridges:
            bridges.append(edge.bridge_id)
        cur = prev_node[cur]
    path.append(from_node)
    path.reverse()
    edge_ids.reverse()
    bridges.reverse()

    return RouteResult(
        from_node=from_node,
        to_node=to_node,
        path=path,
        edge_ids=edge_ids,
        total_cost=round(dist[to_node], 2),
        feasible=True,
        uses_bridges=bridges,
        mode=transport_mode,
        reason=f"Shortest {transport_mode} path via {len(edge_ids)} segments (cost {round(dist[to_node], 2)}).",
    )


def calculate_alternative_route(
    graph: CityGraph,
    from_node: str,
    to_node: str,
    transport_mode: TransportMode = "road",
    avoid_edges: Optional[Iterable[str]] = None,
    avoid_bridges: Optional[Iterable[str]] = None,
) -> RouteResult:
    """Compute shortest alternative route while excluding specified edges or bridges."""
    return calculate_route(
        graph=graph,
        from_node=from_node,
        to_node=to_node,
        transport_mode=transport_mode,
        avoid_edges=avoid_edges,
        avoid_bridges=avoid_bridges,
    )


def validate_route_live(graph: CityGraph, route: RouteResult) -> tuple[bool, list[str]]:
    """Verify every edge in an existing route is still open and supports the route's mode."""
    if not route.feasible or not route.path:
        return False, [route.reason or "Route marked infeasible"]
    if len(route.path) == 1:
        return True, []

    edge_map = {e.id: e for e in graph.edges}
    issues: list[str] = []
    for eid in route.edge_ids:
        edge = edge_map.get(eid)
        if edge is None:
            issues.append(f"Missing edge {eid}")
            continue
        if edge.status == "blocked":
            label = f"Bridge {edge.bridge_id}" if edge.bridge_id else edge.name
            issues.append(f"{label} ({eid}) is BLOCKED")
        elif edge.status == "flooded_boat_only" and route.mode != "boat":
            issues.append(f"{edge.name} ({eid}) is flooded (boat-only)")
        elif route.mode not in edge.allowed_modes:
            issues.append(f"{edge.name} ({eid}) does not allow {route.mode} transport")
    return len(issues) == 0, issues
