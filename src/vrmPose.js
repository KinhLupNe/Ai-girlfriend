// Tư thế tự viết của Lym (thở, xuôi tay, cử chỉ) được viết theo trục xương của
// VRM 1.0. Xương chuẩn hoá của VRM 0.x quay ngược chiều trục X và Z, giống cách
// three-vrm-animation lật hai trục này khi chạy .vrma cho VRM 0.x. Không lật thì
// góc "hạ tay" thành "giơ tay" (10/12/2026).

export function vrmMetaVersion(vrm) {
  return vrm?.meta?.metaVersion === '0' ? '0' : '1';
}

export function poseRotation(x, y, z, metaVersion) {
  return metaVersion === '0' ? [-x, y, -z] : [x, y, z];
}
