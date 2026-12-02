<?php
/**
 * Calls to the Oyen Writer service.
 *
 * @package Abai
 */

namespace Abai;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * HTTP client for the service. Signed requests carry no credentials in the clear; the secret
 * only ever produces an HMAC.
 */
final class Api_Client {

	/**
	 * Make a request.
	 *
	 * @param string     $method HTTP method.
	 * @param string     $path   Path with query string, starting with /v1.
	 * @param array|null $body   JSON body.
	 * @param bool       $signed Sign with the site credentials (false only for the connect flow).
	 * @return array|WP_Error Decoded JSON on success.
	 */
	public static function request( $method, $path, $body = null, $signed = true ) {
		// An empty PHP array would encode as "[]"; the service expects a JSON object.
		$json    = null === $body ? '' : ( array() === $body ? '{}' : (string) wp_json_encode( $body ) );
		$headers = array(
			'Accept'           => 'application/json',
			'X-Plugin-Version' => ABAI_VERSION,
		);
		if ( '' !== $json ) {
			$headers['Content-Type'] = 'application/json';
		}

		if ( $signed ) {
			$creds = Options::credentials();
			if ( null === $creds ) {
				return new WP_Error( 'abai_not_connected', __( 'This site is not connected yet.', 'oyen-writer' ), array( 'status' => 409 ) );
			}
			$headers = array_merge( $headers, Signer::headers( $creds['site_secret'], $creds['site_key'], $method, $path, $json ) );
		}

		$response = wp_remote_request(
			Options::api_url() . $path,
			array(
				'method'      => $method,
				'timeout'     => 30,
				'redirection' => 0, // Never follow a redirect with a signed request.
				'headers'     => $headers,
				'body'        => '' === $json ? null : $json,
			)
		);
		if ( is_wp_error( $response ) ) {
			return new WP_Error( 'abai_unreachable', __( 'We could not reach the Oyen Writer service. Please try again in a moment.', 'oyen-writer' ), array( 'status' => 502 ) );
		}

		$code = (int) wp_remote_retrieve_response_code( $response );
		$data = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		$data = is_array( $data ) ? $data : array();

		// Anything but 2xx is an error, including redirects (never followed for signed requests).
		if ( $code < 200 || $code > 299 ) {
			$error   = isset( $data['error'] ) ? sanitize_key( (string) $data['error'] ) : 'http_' . $code;
			$message = isset( $data['message'] ) ? sanitize_text_field( (string) $data['message'] ) : __( 'The service returned an error.', 'oyen-writer' );
			return new WP_Error( 'abai_' . $error, $message, array( 'status' => $code ) );
		}
		return $data;
	}
}
