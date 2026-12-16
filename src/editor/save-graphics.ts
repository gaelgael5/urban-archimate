/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
  ConnectionGeometry,
  GraphicsFile,
  LabelGeometry,
  NodeGeometry,
  ViewGraphics
} from '../contract/types.ts';

import { legendPlace } from '../model/legend.ts';

import type { ConnectionEnds, ConnectionSides } from './connection-ends.ts';

/**
 * Rebuilds the graphics file from the current moddle view trees. Only
 * coordinates go in there. The shape of the input graphics is
 * preserved where it still applies: a node stored relative to another
 * stays relative (with recomputed offsets), anchors and label
 * positions are kept for connections that still exist. An end placed
 * by hand along a side is written as drawn now (`ancre_*` and
 * `place_*`).
 */
export function saveGraphics(
    inputGraphics: GraphicsFile,
    viewsByVueId: Map<string, any>
): GraphicsFile {

  const vues: Record<string, ViewGraphics> = {};

  for (const [ vueId, view ] of viewsByVueId) {
    const inputVue = (inputGraphics.vues && inputGraphics.vues[ vueId ]) || {};

    const noeuds: Record<string, NodeGeometry> = {};
    const connexions: Record<string, ConnectionGeometry> = {};

    const absolute = new Map<string, { x: number, y: number }>();

    const collectNode = (node: any) => {
      absolute.set(node.hostNodeId, { x: node.x, y: node.y });

      for (const child of node.nodes || []) {
        collectNode(child);
      }
    };

    const nodes: any[] = [];
    const connections: any[] = [];

    for (const viewElement of view.viewElements || []) {
      if (viewElement.hostConnexionId !== undefined) {
        connections.push(viewElement);
      } else {
        nodes.push(viewElement);
        collectNode(viewElement);
      }
    }

    const writeNode = (node: any) => {
      const inputGeometry =
        (inputVue.noeuds && inputVue.noeuds[ node.hostNodeId ]) || {};

      const parentRef = inputGeometry.relatif;
      const parentPosition = parentRef ? absolute.get(parentRef) : undefined;

      if (parentRef && parentPosition) {
        noeuds[ node.hostNodeId ] = {
          relatif: parentRef,
          dx: node.x - parentPosition.x,
          dy: node.y - parentPosition.y,
          l: node.w,
          h: node.h
        };
      } else {
        noeuds[ node.hostNodeId ] = {
          x: node.x,
          y: node.y,
          l: node.w,
          h: node.h
        };
      }

      // the background color of a note, as kept on the node
      if (typeof node.uaNoteColor === 'string') {
        noeuds[ node.hostNodeId ].couleur = node.uaNoteColor;
      }

      for (const child of node.nodes || []) {
        writeNode(child);
      }
    };

    for (const node of nodes) {
      writeNode(node);
    }

    for (const connection of connections) {
      const inputGeometry =
        (inputVue.connexions && inputVue.connexions[ connection.hostConnexionId ]) || {};

      const geometry: ConnectionGeometry = {};

      // an end placed by hand: its side and its place along it, as
      // drawn now (kept by the editor in uaEnds); any other end keeps
      // the side received at load or copied with the line (uaSides)
      const ends: ConnectionEnds = connection.uaEnds || {};
      const sides: ConnectionSides = connection.uaSides || {};

      if (ends.source) {
        geometry.ancre_source = ends.source.ancre;
        geometry.place_source = ends.source.place;
      } else if (sides.source) {
        geometry.ancre_source = sides.source;
      }

      if (ends.cible) {
        geometry.ancre_cible = ends.cible.ancre;
        geometry.place_cible = ends.cible.place;
      } else if (sides.cible) {
        geometry.ancre_cible = sides.cible;
      }

      const waypoints = (connection.waypointsNode &&
        connection.waypointsNode.waypoints) || [];

      // the first and last waypoints are the docking points on the
      // shapes; only the intermediate bendpoints go in the file
      const intermediate = waypoints.slice(1, -1)
        .map((waypoint: any) => ({ x: waypoint.x, y: waypoint.y }));

      if (intermediate.length) {
        geometry.points = intermediate;
      }

      // label positions live on the moddle connection (uaLabels, by
      // rank, maintained by the editor); a label never moved and
      // never positioned stores nothing
      const uaLabels = connection.uaLabels || {};
      const libelles: Record<string, LabelGeometry> = {};

      for (const [ rang, position ] of Object.entries(uaLabels)) {
        if (rang === '0') {
          geometry.libelle = { ...(position as LabelGeometry) };
        } else {
          libelles[ rang ] = { ...(position as LabelGeometry) };
        }
      }

      if (!geometry.libelle && inputGeometry.libelle) {
        geometry.libelle = { ...inputGeometry.libelle };
      }

      if (Object.keys(libelles).length) {
        geometry.libelles = libelles;
      }

      connexions[ connection.hostConnexionId ] = geometry;
    }

    const vueGraphics: ViewGraphics = {};

    if (Object.keys(noeuds).length) {
      vueGraphics.noeuds = noeuds;
    }

    if (Object.keys(connexions).length) {
      vueGraphics.connexions = connexions;
    }

    // the legend box of the view, at its place, shown or hidden
    if (view.uaLegendBox) {
      vueGraphics.legende = legendPlace(view.uaLegendBox);
    }

    vues[ vueId ] = vueGraphics;
  }

  return { vues };
}
