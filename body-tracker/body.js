// The figure: a jointed mannequin built straight from the 70 tracked points, hands included.
import * as THREE from 'three';

const V = (o, j) => new THREE.Vector3(o[3 * j], -o[3 * j + 1], -o[3 * j + 2]);          // camera axes (y down, z away) -> three.js axes
const HAND = { L: [62, [45, 49, 53, 57, 61]], R: [41, [24, 28, 32, 36, 40]] };
export const BONES = [[69, 5], [69, 6], [5, 7], [7, 62], [6, 8], [8, 41], [5, 9], [6, 10], [9, 10], [9, 11], [11, 13], [10, 12], [12, 14], [13, 15], [14, 18], [69, 0],
  ...Object.values(HAND).flatMap(([w, f]) => f.flatMap(k => [[w, k], [k, k - 1], [k - 1, k - 2], [k - 2, k - 3]]))];

/** look: optional materials for parts of the figure (skin, top, waist, legs, shoes, leftJoints, rightJoints) and `bulk`, how muscular it is (1 = normal). */
export function buildBody(parent, look = {}) {
  const paint = (c, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.02 }), shell = paint(0xe9e4da), left = paint(0xe8793a), right = paint(0x3d8fd6), dark = paint(0x32363e, 0.7), skin = look.skin ?? shell, top = look.top ?? shell, waistMat = look.waist ?? dark, legs = look.legs ?? shell, shoes = look.shoes ?? shell;
  const up = new THREE.Vector3(0, 1, 0), group = new THREE.Group(); parent.add(group);
  const mesh = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; group.add(q); return q; }, ball = new THREE.SphereGeometry(1, 28, 20);
  const limb = (profile, m) => mesh(new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(p => new THREE.Vector2(...p))).getPoints(20), 28), m);       // unit length along +Y
  const bulk = look.bulk ?? 1, span = (q, a, b, w = 1) => { const d = b.clone().sub(a), l = d.length() || 1e-6; q.position.copy(a); q.quaternion.setFromUnitVectors(up, d.divideScalar(l)); q.scale.set(w, l, w); };
  const frame = (q, at, x, y) => { const z = x.clone().cross(y).normalize(), yy = z.clone().cross(x).normalize(); q.position.copy(at); q.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, yy, z)); };
  const joint = (r, m) => { const q = mesh(ball, m); q.scale.setScalar(r); return q; };

  const parts = { L: [5, 7, 62, 9, 11, 13, 15, 16, 17, look.leftJoints ?? left], R: [6, 8, 41, 10, 12, 14, 18, 19, 20, look.rightJoints ?? right] }, sides = Object.entries(parts).map(([s, [sh, el, wr, hip, kn, an, toe, small, heel, tint]]) => ({
    s, sh, el, wr, hip, kn, an, toe, small, heel, upper: limb([[0.04, 0], [0.05, 0.25], [0.043, 0.7], [0.034, 1]], skin), fore: limb([[0.034, 0], [0.041, 0.22], [0.033, 0.65], [0.025, 1]], skin), thigh: limb([[0.066, 0], [0.075, 0.2], [0.06, 0.65], [0.046, 1]], legs), shin: limb([[0.044, 0], [0.053, 0.25], [0.041, 0.65], [0.031, 1]], legs),
    shoulder: joint(0.052 * (look.bulk ?? 1), tint), elbow: joint(0.037 * (look.bulk ?? 1), tint), wrist: joint(0.027, tint), hipBall: joint(0.066, look.legs ?? dark), knee: joint(0.048 * (1 + (look.bulk ?? 1)) / 2, look.legs ?? tint), ankle: joint(0.034, look.shoes ?? tint), foot: limb([[0, -0.12], [0.03, -0.04], [0.043, 0.3], [0.042, 0.75], [0.026, 1.02], [0, 1.08]], shoes),
    palm: mesh(ball, skin), fingers: HAND[s][1].map(k => [k, [0, 1, 2].map(i => limb([[0.0095 - i * 0.001, 0], [0.0085 - i * 0.001, 1]], skin)), [0, 1, 2, 3].map(i => joint(0.0096 - i * 0.001, i ? skin : tint))]) }));
  const chest = mesh(ball, top), belly = mesh(ball, look.top ?? waistMat), hips = mesh(ball, look.legs ?? shell), neck = limb([[0.05, 0], [0.045, 0.5], [0.05, 1]], look.skin ?? dark), head = new THREE.Group(); group.add(head);
  { const add = (q, at, scale) => { q.position.set(...at); q.scale.set(...scale); q.castShadow = true; head.add(q); }, skull = new THREE.SphereGeometry(0.1, 48, 36), a = skull.attributes.position;
    for (let i = 0; i < a.count; i++) { const y = a.getY(i) * 10, low = Math.max(0, -y); a.setXYZ(i, a.getX(i) * (0.88 + 0.1 * low * (1 - low) - 0.1 * low * low), 0.03 + y * (y < 0 ? 0.142 : 0.108), a.getZ(i) * (1.02 + 0.28 * low * (1 - low)) + 0.004 + 0.03 * low * low); }   // one egg shape that narrows into a jaw
    skull.computeVertexNormals(); add(new THREE.Mesh(skull, skin), [0, 0, 0], [1, 1, 1]); add(new THREE.Mesh(ball, skin), [0, -0.004, 0.112], [0.013, 0.022, 0.016]);
    for (const s of [-1, 1]) { add(new THREE.Mesh(ball, dark), [s * 0.034, 0.028, 0.094], [0.014, 0.0095, 0.008]); add(new THREE.Mesh(ball, look.skin ?? (s > 0 ? left : right)), [s * 0.088, 0, 0], [0.009, 0.023, 0.016]); } }

  return {
    group, head,
    /** o: 70 joints in camera space. */
    update(o) {
      const p = j => V(o, j), mid = (a, b, t = 0.5) => p(a).lerp(p(b), t), hip = mid(9, 10), top = p(69), across = p(5).sub(p(6)).normalize(), hipAcross = p(9).sub(p(10)).normalize(), spine = top.clone().sub(hip), H = spine.length(), dir = spine.clone().normalize(), wide = p(5).distanceTo(p(6));
      frame(chest, hip.clone().addScaledVector(spine, 0.7), across, dir); chest.scale.set(wide * 0.47 * (1 + bulk) / 2, H * 0.36, wide * 0.31 * bulk);
      frame(belly, hip.clone().addScaledVector(spine, 0.36), across.clone().add(hipAcross).normalize(), dir); belly.scale.set(wide * 0.35, H * 0.26, wide * 0.26);
      frame(hips, hip.clone().addScaledVector(spine, 0.08), hipAcross, dir); hips.scale.set(wide * 0.42, H * 0.2, wide * 0.29);
      for (const q of sides) {
        const S = p(q.sh), E = p(q.el), W = p(q.wr), P = p(q.hip), K = p(q.kn), A = p(q.an);
        span(q.upper, S, E, bulk); span(q.fore, E, W, bulk); span(q.thigh, P, K, (1 + bulk) / 2); span(q.shin, K, A, (1 + bulk) / 2); q.shoulder.position.copy(S); q.elbow.position.copy(E); q.wrist.position.copy(W); q.hipBall.position.copy(P); q.knee.position.copy(K); q.ankle.position.copy(A);
        span(q.foot, p(q.heel).lerp(A, 0.25), p(q.toe).lerp(p(q.small), 0.4));
        const [, f] = HAND[q.s], idx = p(f[1]), lit = p(f[4]), knuckles = idx.clone().add(lit).add(p(f[2])).add(p(f[3])).multiplyScalar(0.25), long = knuckles.clone().sub(W), side = idx.clone().sub(lit).normalize();
        frame(q.palm, W.clone().addScaledVector(long, 0.55), side, long.clone().normalize()); q.palm.scale.set(idx.distanceTo(lit) * 0.62 + 0.008, long.length() * 0.58, 0.017);
        for (const [k, bones, dots] of q.fingers) { bones.forEach((b, i) => span(b, p(k - i), p(k - i - 1))); dots.forEach((d, i) => d.position.copy(p(k - i))); }
      }
      const ears = mid(3, 4), eyes = mid(1, 2), side = p(3).sub(p(4)).normalize(), face = eyes.clone().sub(ears), z = face.addScaledVector(side, -face.dot(side)).normalize(), y = z.clone().cross(side).normalize(), tilt = 0.18;
      const zz = z.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(y, -Math.sin(tilt)), yy = zz.clone().cross(side); head.position.copy(ears); head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, yy, zz)); const size = Math.min(1.25, Math.max(0.8, p(3).distanceTo(p(4)) / 0.15)); head.scale.setScalar(size);
      span(neck, top.clone().addScaledVector(dir, -0.02), ears.clone().addScaledVector(yy, -0.05));
    },
  };
}
