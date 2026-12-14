<?php
/**
 * Outbound destination checks (host allowlist, https only, no private or special addresses).
 *
 * @package ScrollCraftAI
 */

namespace ScrollCraftAI;

defined( 'ABSPATH' ) || exit;

/**
 * Pure functions. A destination is accepted only if ALL of these hold: https, no user info, port 443, a real DNS name (never
 * an IP literal in any notation), not a local/internal suffix, on the administrator's allowlist, and every address it
 * resolves to is public. Resolution failure fails closed.
 *
 * Known limit: the check resolves the name itself and the HTTP library resolves it again, so a DNS-rebinding race is
 * narrowed (WordPress also rejects unsafe URLs) but not eliminated. See docs/AI-ADDON.md.
 */
final class Url_Guard {

	private const BAD_SUFFIX = '/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/';

	/**
	 * Is this a plausible public DNS host name (not an IP in any notation)?
	 *
	 * @param string $host Lower-case host.
	 */
	public static function valid_hostname( string $host ): bool {
		if ( strlen( $host ) < 4 || strlen( $host ) > 253 ) {
			return false;
		}
		if ( 1 !== preg_match( '/^(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9\-]{2,59})$/D', $host ) ) {
			return false;
		}
		return 1 !== preg_match( self::BAD_SUFFIX, $host );
	}

	/**
	 * Is this an allowlist entry: a valid host name, or "*." followed by one?
	 *
	 * @param string $pattern Entry.
	 */
	public static function valid_pattern( string $pattern ): bool {
		$pattern = strtolower( $pattern );
		if ( str_starts_with( $pattern, '*.' ) ) {
			$pattern = substr( $pattern, 2 );
		}
		return self::valid_hostname( $pattern );
	}

	/**
	 * Is the host on the allowlist? Exact match, or "*.example.com" for subdomains (not the apex).
	 *
	 * @param string            $host    Lower-case host.
	 * @param array<int,string> $allowed Allowlist entries.
	 */
	public static function host_allowed( string $host, array $allowed ): bool {
		foreach ( $allowed as $entry ) {
			$entry = strtolower( trim( (string) $entry ) );
			if ( ! self::valid_pattern( $entry ) ) {
				continue;
			}
			if ( $entry === $host ) {
				return true;
			}
			if ( str_starts_with( $entry, '*.' ) && str_ends_with( $host, substr( $entry, 1 ) ) && strlen( $host ) > strlen( $entry ) - 1 ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Is this IP address publicly routable?
	 *
	 * @param string $ip IPv4 or IPv6 text.
	 */
	public static function public_ip( string $ip ): bool {
		if ( 1 === preg_match( '/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i', $ip, $m ) ) {
			$ip = $m[1];
		}
		if ( false === filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE ) ) {
			return false;
		}
		if ( false !== filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 ) ) {
			$n = ip2long( $ip );
			if ( false === $n ) {
				return false;
			}
			foreach ( array( array( '100.64.0.0', 10 ), array( '198.18.0.0', 15 ), array( '192.0.0.0', 24 ), array( '0.0.0.0', 8 ), array( '224.0.0.0', 4 ) ) as $r ) {
				$mask = -1 << ( 32 - $r[1] );
				if ( ( $n & $mask ) === ( ip2long( $r[0] ) & $mask ) ) {
					return false;
				}
			}
			return true;
		}
		$bin = inet_pton( $ip );
		if ( false === $bin ) {
			return false;
		}
		$hex = bin2hex( $bin );
		// ::, ::1, fc00::/7, fe80::/10, ff00::/8, 64:ff9b::/96 (NAT64) and 2002::/16 (6to4) embed or mean local addresses.
		if ( str_starts_with( $hex, '000000000000000000000000' ) ) {
			return false;
		}
		$first = hexdec( substr( $hex, 0, 4 ) );
		if ( ( $first & 0xfe00 ) === 0xfc00 || ( $first & 0xffc0 ) === 0xfe80 || ( $first & 0xff00 ) === 0xff00 || 0x2002 === $first || str_starts_with( $hex, '0064ff9b' ) ) {
			return false;
		}
		return true;
	}

	/**
	 * Default resolver: all A and AAAA addresses of a host.
	 *
	 * @param string $host Host.
	 * @return array<int,string>
	 */
	public static function resolve( string $host ): array {
		$ips = array();
		$a   = gethostbynamel( $host );
		if ( is_array( $a ) ) {
			$ips = $a;
		}
		if ( function_exists( 'dns_get_record' ) ) {
			$aaaa = dns_get_record( $host, DNS_AAAA );
			foreach ( is_array( $aaaa ) ? $aaaa : array() as $rec ) {
				if ( isset( $rec['ipv6'] ) ) {
					$ips[] = (string) $rec['ipv6'];
				}
			}
		}
		return $ips;
	}

	/**
	 * Check a full URL.
	 *
	 * @param string                                    $url      URL.
	 * @param array<int,string>                         $allowed  Allowlist.
	 * @param (callable(string):array<int,string>)|null $resolver Host to addresses (default: DNS).
	 * @return array{ok:bool,code:string,message:string,host:string}
	 */
	public static function check( string $url, array $allowed, ?callable $resolver = null ): array {
		$fail = static fn( string $code, string $msg ): array => array(
			'ok'      => false,
			'code'    => $code,
			'message' => $msg,
			'host'    => '',
		);
		if ( strlen( $url ) > 2048 || 1 === preg_match( '/[\x00-\x20\x7F\\\\]/', $url ) ) {
			return $fail( 'bad_url', 'The address is not a plain URL.' );
		}
		if ( 1 !== preg_match( '#^https://#i', $url ) ) {
			return $fail( 'not_https', 'Only https addresses are allowed.' );
		}
		$p = parse_url( $url ); // phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- pure helper, also run outside WordPress.
		if ( ! is_array( $p ) || empty( $p['host'] ) ) {
			return $fail( 'bad_url', 'The address could not be read.' );
		}
		if ( isset( $p['user'] ) || isset( $p['pass'] ) ) {
			return $fail( 'userinfo', 'Addresses with a user name or password are not allowed.' );
		}
		if ( isset( $p['port'] ) && 443 !== (int) $p['port'] ) {
			return $fail( 'port', 'Only the standard https port is allowed.' );
		}
		$host = strtolower( rtrim( (string) $p['host'], '.' ) );
		if ( ! self::valid_hostname( $host ) ) {
			return $fail( 'bad_host', 'The host must be a public DNS name, not an IP address or a local name.' );
		}
		if ( ! self::host_allowed( $host, $allowed ) ) {
			return $fail( 'host_not_allowed', 'That host is not on the allowlist.' );
		}
		$ips = null !== $resolver ? $resolver( $host ) : self::resolve( $host );
		if ( array() === $ips ) {
			return $fail( 'dns_failed', 'The host name could not be resolved.' );
		}
		foreach ( $ips as $ip ) {
			if ( ! self::public_ip( $ip ) ) {
				return $fail( 'private_ip', 'The host resolves to a private or reserved address.' );
			}
		}
		return array(
			'ok'      => true,
			'code'    => 'ok',
			'message' => '',
			'host'    => $host,
		);
	}
}
