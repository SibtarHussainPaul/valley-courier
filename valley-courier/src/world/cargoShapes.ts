import * as THREE from 'three';

export type CargoKind =
  | 'parcel'
  | 'newspaper'
  | 'bread'
  | 'bag'
  | 'milk'
  | 'books'
  | 'sheep'
  | 'letters'
  | 'firewood'
  | 'water'
  | 'medicine'
  | 'glassware'
  | 'wedding-cake'
  | 'apples'
  | 'beehive'
  | 'power-parts'
  | 'fuel-can'
  | 'flowers'
  | 'guitar'
  | 'electronics'
  | 'ice-cream'
  | 'jewelry'
  | 'tools'
  | 'coffee'
  | 'sports-ball'
  | 'relief-crate';

export const CARGO_LABELS: Record<CargoKind, string> = {
  parcel: 'Parcel Box',
  newspaper: 'Newspapers',
  bread: 'Fresh Bread',
  bag: 'Courier Bag',
  milk: 'Milk Crate',
  books: 'School Books',
  sheep: 'Lost Sheep',
  letters: 'Mail Bundle',
  firewood: 'Firewood Logs',
  water: 'Water Jug',
  medicine: 'Medicine Kit',
  glassware: 'Glassware',
  'wedding-cake': 'Wedding Cake',
  apples: 'Apple Crate',
  beehive: 'Beehive Box',
  'power-parts': 'Power Parts',
  'fuel-can': 'Fuel Can',
  flowers: 'Flower Bouquet',
  guitar: 'Guitar Case',
  electronics: 'Tech Monitor',
  'ice-cream': 'Ice Cream Box',
  jewelry: 'Jewelry Case',
  tools: 'Toolbox',
  coffee: 'Coffee Tray',
  'sports-ball': 'Match Ball',
  'relief-crate': 'Relief Crate',
};

export function buildCargoMesh(kind: CargoKind): THREE.Group {
  const g = new THREE.Group();
  g.name = `cargo-${kind}`;

  const mat = (color: number, roughness = 0.65, metalness = 0.05): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  switch (kind) {
    case 'bread': {
      const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.56, 6, 12), mat(0xd18a3f, 0.85));
      loaf.rotation.z = Math.PI / 2;
      g.add(loaf);
      const score = mat(0x8c521c, 0.9);
      for (const sx of [-0.18, 0, 0.18]) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.34), score);
        line.position.set(sx, 0.21, 0);
        g.add(line);
      }
      break;
    }

    case 'milk': {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.76), mat(0x4b7496, 0.72));
      crate.position.y = -0.05;
      g.add(crate);
      const bottleMat = mat(0xf6f8fa, 0.22);
      const capMat = mat(0x2867a8, 0.45);
      for (const [bx, bz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]] as const) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.46, 10), bottleMat);
        b.position.set(bx, 0.18, bz);
        g.add(b);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8), capMat);
        cap.position.set(bx, 0.44, bz);
        g.add(cap);
      }
      break;
    }

    case 'books': {
      const colors = [0xb33f34, 0x2c6b58, 0x305882];
      const pages = mat(0xf2ead7, 0.85);
      for (let i = 0; i < 3; i += 1) {
        const y = -0.22 + i * 0.2;
        const cover = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.5), mat(colors[i] ?? 0x444444, 0.6));
        cover.position.set((i - 1) * 0.04, y, 0);
        cover.rotation.y = (i - 1) * 0.16;
        g.add(cover);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.63, 0.11, 0.46), pages);
        edge.position.set((i - 1) * 0.04 + 0.03, y, 0);
        edge.rotation.y = (i - 1) * 0.16;
        g.add(edge);
      }
      break;
    }

    case 'sheep': {
      const wool = mat(0xf4f1e8, 0.92);
      const dark = mat(0x2f2d2c, 0.82);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), wool);
      body.scale.set(0.95, 0.85, 1.25);
      body.position.y = 0.08;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.34), dark);
      head.position.set(0, 0.18, 0.46);
      g.add(head);
      for (const [lx, lz] of [[-0.17, 0.22], [0.17, 0.22], [-0.17, -0.22], [0.17, -0.22]] as const) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.36, 8), dark);
        leg.position.set(lx, -0.26, lz);
        g.add(leg);
      }
      break;
    }

    case 'firewood': {
      const bark = mat(0x6b4528, 0.92);
      const cut = mat(0xc79e6d, 0.85);
      for (const [ox, oy] of [[-0.18, -0.1], [0.18, -0.1], [0, 0.14]] as const) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.92, 9), bark);
        log.rotation.x = Math.PI / 2;
        log.position.set(ox, oy, 0);
        g.add(log);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.94, 9), cut);
        face.rotation.x = Math.PI / 2;
        face.position.set(ox, oy, 0);
        g.add(face);
      }
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 16), mat(0xd4b255, 0.8));
      strap.position.set(0, 0.02, 0);
      g.add(strap);
      break;
    }

    case 'water': {
      const jugMat = new THREE.MeshStandardMaterial({
        color: 0x3ba8de,
        transparent: true,
        opacity: 0.88,
        roughness: 0.15,
      });
      const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.66, 14), jugMat);
      g.add(jug);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.18, 10), jugMat);
      neck.position.y = 0.39;
      g.add(neck);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), mat(0xf4f6f8, 0.4));
      cap.position.y = 0.5;
      g.add(cap);
      break;
    }

    case 'medicine': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.58), mat(0xf4f7f9, 0.45));
      g.add(box);
      const red = mat(0xd13636, 0.45);
      for (const side of [-1, 1]) {
        const cv = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.06), red);
        cv.position.set(0, 0, side * 0.29);
        g.add(cv);
        const ch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), red);
        ch.position.set(0, 0, side * 0.29);
        g.add(ch);
      }
      break;
    }

    case 'glassware': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.26, 0.64), mat(0x9e7144, 0.85));
      frame.position.y = -0.18;
      g.add(frame);
      const glass = new THREE.MeshStandardMaterial({
        color: 0x7be0ed,
        transparent: true,
        opacity: 0.78,
        roughness: 0.1,
        metalness: 0.2,
      });
      for (const gx of [-0.22, 0, 0.22]) {
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.48, 10), glass);
        jar.position.set(gx, 0.12, 0);
        g.add(jar);
      }
      break;
    }

    case 'wedding-cake': {
      const icing = mat(0xfaf5ef, 0.55);
      const ribbon = mat(0xe37da2, 0.5);
      const tiers: Array<[number, number, number]> = [
        [0.44, 0.24, -0.2],
        [0.32, 0.22, 0.03],
        [0.2, 0.2, 0.24],
      ];
      for (const [r, h, y] of tiers) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), icing);
        t.position.y = y;
        g.add(t);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.01, r + 0.01, 0.05, 16), ribbon);
        band.position.y = y - h / 2 + 0.04;
        g.add(band);
      }
      const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), mat(0xf2c94c, 0.25, 0.6));
      topper.position.y = 0.42;
      g.add(topper);
      break;
    }

    case 'apples': {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.74), mat(0x9e6f3d, 0.88));
      basket.position.y = -0.1;
      g.add(basket);
      const appleMat = mat(0xd1362e, 0.35);
      const leafMat = mat(0x3a8240, 0.65);
      for (const [ax, az] of [[-0.22, -0.18], [0.22, -0.18], [0, 0], [-0.22, 0.18], [0.22, 0.18]] as const) {
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), appleMat);
        a.position.set(ax, 0.18, az);
        g.add(a);
      }
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.06), leafMat);
      leaf.position.set(0, 0.33, 0);
      g.add(leaf);
      break;
    }

    case 'beehive': {
      const wood = mat(0xdba23b, 0.78);
      const cap = mat(0x8c5f26, 0.8);
      const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.76), wood);
      box1.position.y = -0.16;
      g.add(box1);
      const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.32, 0.72), wood);
      box2.position.y = 0.2;
      g.add(box2);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.82), cap);
      lid.position.y = 0.4;
      g.add(lid);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.06), mat(0x261c12));
      slot.position.set(0, -0.28, 0.39);
      g.add(slot);
      break;
    }

    case 'power-parts': {
      const metal = mat(0x52606d, 0.4, 0.7);
      const copper = mat(0xb86d3b, 0.35, 0.65);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, 0.68), metal);
      g.add(core);
      for (const cx of [-0.22, 0.22]) {
        const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 12), copper);
        coil.position.set(cx, 0.42, 0);
        g.add(coil);
      }
      break;
    }

    case 'fuel-can': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.64), mat(0xc7362c, 0.45, 0.25));
      g.add(body);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.36), mat(0x2a2d32, 0.6));
      handle.position.set(0, 0.38, -0.05);
      g.add(handle);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8), mat(0xd1d6db, 0.3, 0.7));
      spout.position.set(0, 0.38, 0.26);
      spout.rotation.x = 0.55;
      g.add(spout);
      break;
    }

    case 'flowers': {
      const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 10), mat(0xe8d9c0, 0.85));
      wrap.rotation.x = Math.PI;
      wrap.position.y = -0.14;
      g.add(wrap);
      const colors = [0xe0486c, 0xf2c94c, 0xc75ce0, 0xf27d42];
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mat(colors[i] ?? 0xff5577, 0.5));
        bloom.position.set(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15);
        g.add(bloom);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0xfff0c2, 0.5));
      center.position.y = 0.28;
      g.add(center);
      break;
    }

    case 'guitar': {
      const wood = mat(0xb86f34, 0.45);
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12), wood);
      lower.rotation.x = Math.PI / 2;
      lower.position.y = -0.18;
      g.add(lower);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12), wood);
      upper.rotation.x = Math.PI / 2;
      upper.position.y = 0.08;
      g.add(upper);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.06), mat(0x3d281a, 0.7));
      neck.position.y = 0.42;
      g.add(neck);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10), mat(0x1e1812));
      hole.rotation.x = Math.PI / 2;
      hole.position.y = -0.06;
      g.add(hole);
      break;
    }

    case 'electronics': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.1), mat(0x222830, 0.35, 0.4));
      frame.position.y = 0.1;
      g.add(frame);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.48, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x3b8ec4, emissive: 0x1e5c8a, emissiveIntensity: 0.5 }),
      );
      screen.position.y = 0.1;
      g.add(screen);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.24), mat(0x222830, 0.4));
      base.position.y = -0.24;
      g.add(base);
      break;
    }

    case 'ice-cream': {
      const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.62), mat(0x5ec4d9, 0.4));
      g.add(cooler);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.66), mat(0xf4f8fa, 0.35));
      lid.position.y = 0.28;
      g.add(lid);
      const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0xf59ab4, 0.5));
      scoop.position.y = 0.44;
      g.add(scoop);
      break;
    }

    case 'jewelry': {
      const velvet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.48), mat(0x4b2c6b, 0.85));
      velvet.position.y = -0.08;
      g.add(velvet);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22),
        new THREE.MeshStandardMaterial({
          color: 0x9ef4ff,
          emissive: 0x2ca8c2,
          emissiveIntensity: 0.45,
          roughness: 0.08,
          metalness: 0.5,
        }),
      );
      gem.position.y = 0.24;
      g.add(gem);
      break;
    }

    case 'tools': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.4, 0.44), mat(0xc93b32, 0.42, 0.45));
      g.add(body);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), mat(0xd1d6db, 0.25, 0.8));
      handle.position.y = 0.28;
      g.add(handle);
      break;
    }

    case 'coffee': {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.42), mat(0x9e7c58, 0.9));
      tray.position.y = -0.14;
      g.add(tray);
      for (const cx of [-0.16, 0.16]) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.34, 10), mat(0xf4eee4, 0.7));
        cup.position.set(cx, 0.06, 0);
        g.add(cup);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), mat(0x3a2b20, 0.6));
        lid.position.set(cx, 0.25, 0);
        g.add(lid);
      }
      break;
    }

    case 'sports-ball': {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), mat(0xf7f7f5, 0.45));
      g.add(ball);
      const patchMat = mat(0x1f2428, 0.55);
      for (const [px, py, pz] of [[0, 0.3, 0], [0, -0.3, 0], [0.3, 0, 0], [-0.3, 0, 0], [0, 0, 0.3], [0, 0, -0.3]] as const) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), patchMat);
        p.position.set(px, py, pz);
        g.add(p);
      }
      break;
    }

    case 'relief-crate': {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.84), mat(0x526b46, 0.75));
      g.add(crate);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.88), mat(0xe68a2e, 0.6));
      g.add(strap);
      break;
    }

    case 'newspaper': {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.5), mat(0xe3ded3, 0.9));
      g.add(stack);
      const ink = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.44), mat(0x3e464e, 0.85));
      ink.position.y = 0.15;
      g.add(ink);
      const twine = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.34, 0.08), mat(0xc49548, 0.8));
      g.add(twine);
      break;
    }

    case 'letters': {
      const env = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.42), mat(0xf7f5ef, 0.65));
      g.add(env);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.2, 0.08), mat(0xc93b3b, 0.55));
      g.add(ribbon);
      break;
    }

    case 'bag': {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.64, 0.36), mat(0x8c522e, 0.8));
      g.add(pack);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.4), mat(0xd9b355, 0.3, 0.6));
      buckle.position.y = 0.06;
      g.add(buckle);
      break;
    }

    case 'parcel':
    default: {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.64, 0.68), mat(0xd19449, 0.72));
      g.add(box);
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.7), mat(0xf5ecda, 0.6));
      tape.position.y = 0.08;
      g.add(tape);
      break;
    }
  }

  return g;
}
