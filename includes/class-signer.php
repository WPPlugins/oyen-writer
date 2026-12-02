<?php
/**
 * Request signing in both directions. It mirrors api/src/lib/signing.ts and is tested against the same vector.
 *
 * Formula: hex HMAC-SHA256( secret,
 *       timestamp "\n" nonce "\n" METHOD "\n" path "\n" sha256(body) )
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Signing and verification.
 */
final class Signer {

	const WINDOW_SECONDS = 300;

	/**
	 * Compute a signature.
	 *
	 * @param string $secret    Shared secret.
	 * @param string $timestamp Unix seconds, as a string.
	 * @param string $nonce     Per-request random string.
	 * @param string $method    HTTP method.
	 * @param string $path      Path including the query string, exactly as sent.
	 * @param string $body      Raw request body.
	 * @return string Lowercase hex.
	 */
	public static function signature( $secret, $timestamp, $nonce, $method, $path, $body ) {
		$payload = $timestamp . "\n" . $nonce . "\n" . strtoupper( $method ) . "\n" . $path . "\n" . hash( 'sha256', $body );
		return hash_hmac( 'sha256', $payload, $secret );
	}

	/**
	 * Headers for an outgoing signed request.
	 *
	 * @param string   $secret   Shared secret.
	 * @param string   $site_key Public site key.
	 * @param string   $method   HTTP method.
	 * @param string   $path     Path with query string.
	 * @param string   $body     Raw body.
	 * @param int|null $now      Unix seconds (tests).
	 * @param string   $nonce    Nonce (tests); random when empty.
	 * @return array<string,string>
	 */
	public static function headers( $secret, $site_key, $method, $path, $body, $now = null, $nonce = '' ) {
		$timestamp = (string) ( null === $now ? time() : $now );
		if ( '' === $nonce ) {
			$nonce = bin2hex( random_bytes( 16 ) );
		}
		return array(
			'X-Site-Key'  => $site_key,
			'X-Timestamp' => $timestamp,
			'X-Nonce'     => $nonce,
			'X-Signature' => self::signature( $secret, $timestamp, $nonce, $method, $path, $body ),
		);
	}

	/**
	 * Verify an incoming signature (no replay check; the caller does that).
	 *
	 * @param string   $secret    Shared secret.
	 * @param string   $timestamp X-Timestamp.
	 * @param string   $nonce     X-Nonce.
	 * @param string   $signature X-Signature.
	 * @param string   $method    HTTP method.
	 * @param string   $path      Signed path.
	 * @param string   $body      Raw body.
	 * @param int|null $now       Unix seconds (tests).
	 * @return bool
	 */
	public static function verify( $secret, $timestamp, $nonce, $signature, $method, $path, $body, $now = null ) {
		if ( ! preg_match( '/^\d{9,11}$/', (string) $timestamp ) || ! preg_match( '/^[A-Za-z0-9_-]{16,64}$/', (string) $nonce ) ) {
			return false;
		}
		$now = null === $now ? time() : $now;
		if ( abs( $now - (int) $timestamp ) > self::WINDOW_SECONDS ) {
			return false;
		}
		$expected = self::signature( $secret, (string) $timestamp, (string) $nonce, $method, $path, $body );
		return hash_equals( $expected, strtolower( (string) $signature ) );
	}
}
