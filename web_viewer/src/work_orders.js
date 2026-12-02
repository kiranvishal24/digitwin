/**
 * Mock JSON work-order logger for Phase 1 defect tagging,
 * structured for Phase 2 Spatial VLM natural-language queries.
 */
export class WorkOrderStore {
  constructor(listEl) {
    this.listEl = listEl;
    this.orders = [];
  }

  add({ worldRos, amrPose, note = 'Manual inspection marker' }) {
    const order = {
      id: `WO-${String(this.orders.length + 1).padStart(4, '0')}`,
      timestamp: new Date().toISOString(),
      world_xyz_m: {
        x: Number(worldRos[0].toFixed(3)),
        y: Number(worldRos[1].toFixed(3)),
        z: Number(worldRos[2].toFixed(3)),
      },
      amr_pose: {
        x: Number(amrPose.x.toFixed(3)),
        y: Number(amrPose.y.toFixed(3)),
        yaw_deg: Number(((amrPose.yaw * 180) / Math.PI).toFixed(1)),
      },
      vlm_query: null, // Populated in Phase 2 Spatial VLM
      defect_notes: note,
      status: 'OPEN',
    };
    this.orders.unshift(order);
    this.#renderItem(order);
    return order;
  }

  exportJson() {
    const blob = new Blob([JSON.stringify(this.orders, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digitwin_work_orders_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  #renderItem(order) {
    const li = document.createElement('li');
    li.innerHTML =
      `<strong>${order.id}</strong> [${order.status}]<br/>` +
      `Pos: (${order.world_xyz_m.x}, ${order.world_xyz_m.y}, ${order.world_xyz_m.z}) m<br/>` +
      `${order.defect_notes}`;
    this.listEl.prepend(li);
  }
}
