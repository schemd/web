// Small reproducible ZIPs, stored without compression. Filenames are fixed by
// the project template. This is loaded only when a visitor requests an archive.
const utf8 = new TextEncoder();
function crc32(bytes: Uint8Array) {
	let crc = -1;
	for (const byte of bytes) {
		crc ^= byte;
		for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
	}
	return ~crc >>> 0;
}
export function archive(files: Record<string, string>) {
	const chunks: BlobPart[] = [],
		index: BlobPart[] = [];
	let offset = 0,
		size = 0,
		count = 0;
	for (const [path, text] of Object.entries(files)) {
		if (
			!/^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*$/.test(path) ||
			path.split('/').some((p) => p === '..' || p === '.')
		)
			throw Error('Invalid project filename');
		const name = utf8.encode(path),
			data = utf8.encode(text);
		const header = new DataView(new ArrayBuffer(30));
		const u16 = (i: number, n: number) => header.setUint16(i, n, true),
			u32 = (i: number, n: number) => header.setUint32(i, n, true);
		u32(0, 0x04034b50);
		u16(4, 20);
		u16(6, 0x800);
		u16(12, 33);
		u32(14, crc32(data));
		u32(18, data.length);
		u32(22, data.length);
		u16(26, name.length);
		const central = new DataView(new ArrayBuffer(46));
		central.setUint32(0, 0x02014b50, true);
		central.setUint16(4, 20, true);
		new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(header.buffer, 4));
		central.setUint32(42, offset, true);
		chunks.push(header.buffer, name, data);
		index.push(central.buffer, name);
		size += 46 + name.length;
		offset += 30 + name.length + data.length;
		count++;
	}
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, 0x06054b50, true);
	end.setUint16(8, count, true);
	end.setUint16(10, count, true);
	end.setUint32(12, size, true);
	end.setUint32(16, offset, true);
	return new Blob([...chunks, ...index, end.buffer], { type: 'application/zip' });
}
export function downloadProject(files: Record<string, string>) {
	const a = document.createElement('a');
	a.href = URL.createObjectURL(archive(files));
	a.download = 'schemd-example.zip';
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
