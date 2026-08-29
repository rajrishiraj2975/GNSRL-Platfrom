import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { ApiError } from "./http";

const ipv4Number = (address: string) => address.split(".")
  .reduce((value, octet) => (value * 256) + Number(octet), 0) >>> 0;

const ipv4Range = (address: string, network: string, bits: number) => {
  const mask = bits === 0 ? 0 : (0xffff_ffff << (32 - bits)) >>> 0;
  return (ipv4Number(address) & mask) === (ipv4Number(network) & mask);
};

const reservedIpv4Ranges = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.31.196.0", 24], ["192.52.193.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["192.175.48.0", 24], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const;

const ipv6Words = (address: string) => {
  if (address.includes("%")) return undefined;
  const pieces = address.toLowerCase().split("::");
  if (pieces.length > 2) return undefined;
  const parseSide = (side: string) => side ? side.split(":").flatMap((part) => {
    if (isIP(part) === 4) {
      const value = ipv4Number(part);
      return [(value >>> 16).toString(16), (value & 0xffff).toString(16)];
    }
    return [part];
  }) : [];
  const left = parseSide(pieces[0]);
  const right = parseSide(pieces[1] ?? "");
  const fill = pieces.length === 2 ? Array(Math.max(0, 8 - left.length - right.length)).fill("0") : [];
  const words = [...left, ...fill, ...right];
  if (words.length !== 8 || words.some((word) => !/^[0-9a-f]{1,4}$/.test(word))) return undefined;
  return words.map((word) => Number.parseInt(word, 16));
};

const ipv6Range = (address: string, network: string, bits: number) => {
  const value = ipv6Words(address);
  const base = ipv6Words(network);
  if (value === undefined || base === undefined) return false;
  const completeWords = Math.floor(bits / 16);
  if (value.slice(0, completeWords).some((word, index) => word !== base[index])) return false;
  const remainingBits = bits % 16;
  if (!remainingBits) return true;
  const mask = (0xffff << (16 - remainingBits)) & 0xffff;
  return (value[completeWords] & mask) === (base[completeWords] & mask);
};

export const isPublicNetworkAddress = (address: string) => {
  const family = isIP(address);
  if (family === 4) {
    return !reservedIpv4Ranges.some(([network, bits]) => ipv4Range(address, network, bits));
  }
  if (family !== 6 || !ipv6Range(address, "2000::", 3)) return false;
  return ![
    ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
  ].some(([network, bits]) => ipv6Range(address, String(network), Number(bits)));
};

/** Pins Custom SMTP to a validated public address to prevent DNS rebinding. */
export const resolvePublicSmtpAddress = async (hostname: string) => {
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ApiError(422, "Custom SMTP host could not be resolved through public DNS");
  }
  if (!addresses.length || addresses.some(({ address }) => !isPublicNetworkAddress(address))) {
    throw new ApiError(422, "Custom SMTP host must resolve only to public network addresses");
  }
  return [...addresses].sort((left, right) => left.family - right.family)[0].address;
};
