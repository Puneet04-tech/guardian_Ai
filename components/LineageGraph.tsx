import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { LineageNode, LineageLink } from '../types';

interface LineageGraphProps {
  nodes: LineageNode[];
  links: LineageLink[];
}

/* Graph colours stay inside the graphite and brass palette. */
const NODE_COLORS = ['#e2a544', '#7cc69d', '#a3c2a8', '#ee8087', '#c8beb0', '#c98c2f'];

export const LineageGraph: React.FC<LineageGraphProps> = ({ nodes, links }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || nodes.length === 0) return;

    const width = 800;
    const height = 500;

    d3.select(svgRef.current).selectAll('*').remove();

    const svg = d3
      .select(svgRef.current)
      .attr('viewBox', [0, 0, width, height])
      .attr('style', 'max-width: 100%; height: auto; display: block;');

    const color = d3.scaleOrdinal(NODE_COLORS);

    const nodesData = nodes.map((d) => ({ ...d })) as (LineageNode & d3.SimulationNodeDatum)[];
    const linksData = links.map((d) => ({ ...d })) as (LineageLink &
      d3.SimulationLinkDatum<d3.SimulationNodeDatum>)[];

    const simulation = d3
      .forceSimulation(nodesData)
      .force(
        'link',
        d3
          .forceLink(linksData)
          .id((d: any) => d.id)
          .distance(110)
      )
      .force('charge', d3.forceManyBody().strength(-320))
      .force('center', d3.forceCenter(width / 2, height / 2));

    svg
      .append('defs')
      .selectAll('marker')
      .data(['end'])
      .enter()
      .append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 18)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('fill', '#a89f91')
      .attr('d', 'M0,-5L10,0L0,5');

    const link = svg
      .append('g')
      .attr('stroke', '#6b6053')
      .attr('stroke-opacity', 0.9)
      .selectAll('line')
      .data(linksData)
      .join('line')
      .attr('stroke-width', 1.25)
      .attr('marker-end', 'url(#arrow)');

    const node = svg
      .append('g')
      .selectAll('circle')
      .data(nodesData)
      .join('circle')
      .attr('r', 7)
      .attr('fill', (d) => color(String(d.group)))
      .attr('stroke', '#191714')
      .attr('stroke-width', 2)
      .attr('cursor', 'grab')
      .call(
        d3
          .drag<SVGCircleElement, any>()
          .on('start', dragstarted)
          .on('drag', dragged)
          .on('end', dragended)
      );

    const text = svg
      .append('g')
      .selectAll('text')
      .data(nodesData)
      .join('text')
      .text((d) => d.label)
      .attr('font-family', 'Inter, sans-serif')
      .attr('font-size', '10px')
      .attr('fill', '#c8beb0')
      .attr('dx', 12)
      .attr('dy', 3.5);

    simulation.on('tick', () => {
      link
        .attr('x1', (d) => (d.source as any).x)
        .attr('y1', (d) => (d.source as any).y)
        .attr('x2', (d) => (d.target as any).x)
        .attr('y2', (d) => (d.target as any).y);

      node.attr('cx', (d) => d.x!).attr('cy', (d) => d.y!);

      text.attr('x', (d) => d.x!).attr('y', (d) => d.y!);
    });

    function dragstarted(event: any) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      event.subject.fx = event.subject.x;
      event.subject.fy = event.subject.y;
    }

    function dragged(event: any) {
      event.subject.fx = event.x;
      event.subject.fy = event.y;
    }

    function dragended(event: any) {
      if (!event.active) simulation.alphaTarget(0);
      event.subject.fx = null;
      event.subject.fy = null;
    }

    return () => {
      simulation.stop();
    };
  }, [nodes, links]);

  return (
    <div className="relative h-full w-full bg-canvas">
      {nodes.length === 0 ? (
        <div className="flex h-full items-center justify-center px-6 text-center text-[12px] text-ink-3">
          No data-flow nodes in this snapshot.
        </div>
      ) : (
        <svg ref={svgRef} className="h-full w-full" />
      )}
    </div>
  );
};
