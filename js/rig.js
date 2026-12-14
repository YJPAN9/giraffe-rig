// Vorwaertskinematik fuer das Giraffen-Rig.
// Die Gelenke kommen aus models/giraffe_rig.json (erzeugt aus source/giraffe_rig.bd).
// Jedes Glied ist ein starres Teil; ein Gelenk dreht sein Kind-Glied (und alles
// darunter) um einen Ankerpunkt.
import * as THREE from "three";

// Sculta/BoneDry sind Z-up, glTF/Three.js sind Y-up: (x, y, z) -> (x, z, -y)
const toYUp = ([x, y, z]) => new THREE.Vector3(x, z, -y);

export class GiraffeRig {
  constructor(model, def) {
    this.model = model;
    this.root = def.root;
    this.links = new Map();
    this.joints = new Map();

    model.updateMatrixWorld(true);
    for (const name of [def.root, ...def.joints.map((j) => j.child)]) {
      const node = model.getObjectByName(name);
      if (!node) throw new Error(`Glied "${name}" fehlt im Modell`);
      node.updateMatrix();
      this.links.set(name, { node, rest: node.matrix.clone() });
    }

    for (const j of def.joints) {
      this.joints.set(j.name, {
        ...j,
        anchorV: toYUp(j.anchor),
        axisV: toYUp(j.axis).normalize(),
        min: j.range[0],
        max: j.range[1],
        angle: 0,
      });
    }
    this.order = this.#topologicalOrder();
  }

  // Eltern-Gelenke vor Kind-Gelenken verarbeiten
  #topologicalOrder() {
    const order = [];
    const done = new Set([this.root]);
    while (order.length < this.joints.size) {
      const before = order.length;
      for (const j of this.joints.values()) {
        if (!done.has(j.child) && done.has(j.parent)) {
          order.push(j);
          done.add(j.child);
        }
      }
      if (order.length === before) throw new Error("Rig ist kein Baum");
    }
    return order;
  }

  setAngle(name, deg) {
    const j = this.joints.get(name);
    j.angle = THREE.MathUtils.clamp(deg, j.min, j.max);
    return j.angle;
  }

  reset() {
    for (const j of this.joints.values()) j.angle = 0;
    this.apply();
  }

  // Pose anwenden: delta(Kind) = delta(Eltern) * T(a) * R(Achse, Winkel) * T(-a)
  apply() {
    const delta = new Map([[this.root, new THREE.Matrix4()]]);
    const rootLink = this.links.get(this.root);
    rootLink.rest.decompose(rootLink.node.position, rootLink.node.quaternion, rootLink.node.scale);

    const t = new THREE.Matrix4();
    const r = new THREE.Matrix4();
    for (const j of this.order) {
      const a = j.anchorV;
      const d = delta.get(j.parent).clone()
        .multiply(t.makeTranslation(a.x, a.y, a.z))
        .multiply(r.makeRotationAxis(j.axisV, THREE.MathUtils.degToRad(j.angle)))
        .multiply(t.makeTranslation(-a.x, -a.y, -a.z));
      delta.set(j.child, d);

      const link = this.links.get(j.child);
      d.clone().multiply(link.rest).decompose(link.node.position, link.node.quaternion, link.node.scale);
    }
  }

  // Ruhepose wiederherstellen (vor dem Abspielen eines Clips)
  restore() {
    for (const { node, rest } of this.links.values()) {
      rest.decompose(node.position, node.quaternion, node.scale);
    }
  }
}

// Sichtbares Skelett: Gelenkpunkte + Knochenlinien, folgt Animation und Pose.
export class SkeletonView {
  constructor(rig, scene) {
    this.rig = rig;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    // Jeder Punkt ist in den lokalen Koordinaten eines Glieds gespeichert
    this.points = [];
    const rootNode = rig.links.get(rig.root).node;
    const restInv = (name) => rig.links.get(name).rest.clone().invert();

    const rootCenter = new THREE.Box3().setFromObject(rootNode).getCenter(new THREE.Vector3());
    this.points.push({ link: rig.root, local: rootCenter.applyMatrix4(restInv(rig.root)) });
    const index = new Map([[rig.root, 0]]); // Glied -> Punkt am Gelenk dieses Glieds

    const bones = [];
    for (const j of rig.order) {
      const i = this.points.push({ link: j.child, local: j.anchorV.clone().applyMatrix4(restInv(j.child)) }) - 1;
      bones.push([index.get(j.parent), i]);
      index.set(j.child, i);
    }

    // Endknochen fuer Blatt-Glieder (Kopf, Unterschenkel, Schwanz): weitester Vertex vom Gelenk
    const parents = new Set(rig.order.map((j) => j.parent));
    for (const j of rig.order) {
      if (parents.has(j.child)) continue;
      const tip = farthestVertex(rig.links.get(j.child).node, j.anchorV);
      const i = this.points.push({ link: j.child, local: tip.applyMatrix4(restInv(j.child)), tip: true }) - 1;
      bones.push([index.get(j.child), i]);
    }

    const overlay = { depthTest: false, transparent: true };
    const dotGeo = new THREE.SphereGeometry(0.045, 12, 8);
    const jointMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, ...overlay });
    const tipMat = new THREE.MeshBasicMaterial({ color: 0x5ec8ff, ...overlay });
    this.dots = this.points.map((p) => {
      const m = new THREE.Mesh(dotGeo, p.tip ? tipMat : jointMat);
      m.renderOrder = 11;
      this.group.add(m);
      return m;
    });

    this.bones = bones;
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(bones.length * 6), 3));
    const lines = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ color: 0x5ec8ff, ...overlay }));
    lines.renderOrder = 10;
    lines.frustumCulled = false;
    this.group.add(lines);
  }

  update() {
    if (!this.group.visible) return;
    this.rig.model.updateMatrixWorld(true);
    const world = this.points.map((p, k) => {
      const v = p.local.clone().applyMatrix4(this.rig.links.get(p.link).node.matrixWorld);
      this.dots[k].position.copy(v);
      return v;
    });
    const arr = this.lineGeo.attributes.position.array;
    this.bones.forEach(([a, b], k) => {
      world[a].toArray(arr, k * 6);
      world[b].toArray(arr, k * 6 + 3);
    });
    this.lineGeo.attributes.position.needsUpdate = true;
  }
}

function farthestVertex(node, from) {
  let best = from.clone();
  let bestD = -1;
  const v = new THREE.Vector3();
  node.updateMatrixWorld(true);
  node.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const d = v.distanceToSquared(from);
      if (d > bestD) { bestD = d; best = v.clone(); }
    }
  });
  return best;
}
