/**
 * Help & feedback: tell us what to build, check the connection, fix common problems.
 * Feedback is sent only when the owner presses Send, and contains only what they typed.
 */
import { useEffect, useState } from '@wordpress/element';
import { Button, Card, CardBody, SelectControl, TextareaControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, Loading, SITE_URL, TabHead, formatDate, ASSETS } from './common';
import { LESSONS } from './lessons';

function FeedbackForm() {
	const [ kind, setKind ] = useState( 'feature' );
	const [ message, setMessage ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ sent, setSent ] = useState( false );
	const [ error, setError ] = useState( '' );

	const send = async () => {
		setBusy( true );
		setError( '' );
		try {
			await api.post( '/feedback', { kind, message } );
			setSent( true );
			setMessage( '' );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};

	return (
		<Card>
			<CardBody>
				<h2 className="abai-h">{ __( 'Tell us what you want', 'oyen-writer' ) }</h2>
				<p>{ __( 'We read every message and build what people ask for. Want a new article template, a feature, or something fixed? Say so here.', 'oyen-writer' ) }</p>
				<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
				{ sent && <p className="abai-inline-ok">{ __( 'Thank you! We got it.', 'oyen-writer' ) }</p> }
				<SelectControl
					label={ __( 'This is a…', 'oyen-writer' ) }
					value={ kind }
					options={ [
						{ value: 'feature', label: __( 'Feature or template idea', 'oyen-writer' ) },
						{ value: 'bug', label: __( 'Problem or bug', 'oyen-writer' ) },
						{ value: 'article', label: __( 'Article that was not good enough', 'oyen-writer' ) },
						{ value: 'praise', label: __( 'Something you love', 'oyen-writer' ) },
					] }
					onChange={ ( v ) => {
						setKind( v );
						setSent( false );
					} }
					__nextHasNoMarginBottom
				/>
				<TextareaControl
					label={ __( 'Your message', 'oyen-writer' ) }
					help={ __( 'Only this text is sent to us, and only when you press Send.', 'oyen-writer' ) }
					value={ message }
					onChange={ ( v ) => {
						setMessage( v );
						setSent( false );
					} }
					rows={ 5 }
					__nextHasNoMarginBottom
				/>
				<Button variant="primary" onClick={ send } isBusy={ busy } disabled={ busy || message.trim().length < 3 }>
					{ __( 'Send', 'oyen-writer' ) }
				</Button>
			</CardBody>
		</Card>
	);
}

function Row( { ok, label, detail } ) {
	return (
		<li className={ ok ? 'is-ok' : 'is-miss' }>
			<span className="abai-seo__mark" aria-hidden="true">{ ok ? '✓' : '!' }</span>
			<span>
				<strong>{ label }</strong>
				{ detail && <span className="abai-seo__tip">{ detail }</span> }
			</span>
		</li>
	);
}

function Health() {
	const [ h, setH ] = useState( null );
	const [ error, setError ] = useState( '' );
	const load = async () => {
		setH( null );
		setError( '' );
		try {
			setH( await api.get( '/health' ) );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
	};
	useEffect( () => {
		load();
	}, [] );

	return (
		<Card>
			<CardBody>
				<h2 className="abai-h">{ __( 'Connection health', 'oyen-writer' ) }</h2>
				<p>{ __( 'If articles are not arriving, this shows why. Nothing here is sent to us.', 'oyen-writer' ) }</p>
				
				<ErrorNotice message={ error } />
				{ ! h && ! error && <Loading /> }
				{ h && (
					<ul className="abai-health">
						<Row ok={ h.connected } label={ __( 'This site is connected', 'oyen-writer' ) } detail={ h.connected ? '' : __( 'Reload this page and press Continue with Google.', 'oyen-writer' ) } />
						<Row
							ok={ h.service_reachable }
							label={ __( 'Your site can reach the Oyen Writer service', 'oyen-writer' ) }
							detail={ h.service_reachable ? '' : __( 'Ask your host whether it blocks outgoing requests, or try again in a minute.', 'oyen-writer' ) }
						/>
						<Row
							ok={ ! h.last_pull_error }
							label={ h.last_pull ? sprintf( /* translators: %s: date and time */ __( 'Last check for new articles: %s', 'oyen-writer' ), formatDate( h.last_pull ) ) : __( 'No check for new articles yet', 'oyen-writer' ) }
							detail={ h.last_pull_error ? __( 'The last check failed. Press Refresh on Home to try again.', 'oyen-writer' ) : '' }
						/>
						<Row
							ok={ ! h.wp_cron_disabled }
							label={ h.wp_cron_disabled ? __( 'WordPress background tasks are turned off', 'oyen-writer' ) : __( 'WordPress background tasks are running', 'oyen-writer' ) }
							detail={ h.wp_cron_disabled ? __( 'DISABLE_WP_CRON is set, so automatic checks need a real server cron. Articles still arrive when you open this page.', 'oyen-writer' ) : '' }
						/>
						<Row ok={ h.https } label={ h.https ? __( 'Your site uses HTTPS', 'oyen-writer' ) : __( 'Your site is not using HTTPS', 'oyen-writer' ) } detail={ h.https ? '' : __( 'HTTPS is strongly recommended. Some hosts also block delivery to plain http sites.', 'oyen-writer' ) } />
					</ul>
				) }
				{ h && (
					<p className="description">
						{ sprintf(
							/* translators: 1: plugin version, 2: WordPress version, 3: PHP version, 4: memory limit */
							__( 'Oyen Writer %1$s · WordPress %2$s · PHP %3$s · memory limit %4$s', 'oyen-writer' ),
							h.plugin_version,
							h.wp_version,
							h.php_version,
							h.memory_limit
						) }
					</p>
				) }
				<Button variant="secondary" onClick={ load }>{ __( 'Check again', 'oyen-writer' ) }</Button>
			</CardBody>
		</Card>
	);
}



/** The how-to library, as links (each opens our website in a new tab; nothing is embedded here). */
function Lessons() {
	return (
		<section className="abai-panel" aria-labelledby="abai-h-lessons">
			<h2 className="abai-panel__h" id="abai-h-lessons">{ __( 'How-to videos', 'oyen-writer' ) }</h2>
			<ul className="abai-lessons">
				{ Object.entries( LESSONS ).map( ( [ id, l ] ) => (
					<li key={ id }>
						<a href={ SITE_URL + '/how-to#' + l.anchor } target="_blank" rel="noopener noreferrer">
							<span className="abai-lessons__img" aria-hidden="true">
								{ ASSETS && <img src={ ASSETS + 'lessons/' + l.anchor + '.webp' } alt="" width="320" height="180" loading="lazy" decoding="async" /> }
								<span className="abai-watchcard__play">
									<svg width="10" height="10" viewBox="0 0 24 24"><path d="M7 4v16l13-8z" fill="currentColor" /></svg>
								</span>
							</span>
							<span className="abai-lessons__t">{ l.title }</span>
							<span className="screen-reader-text">{ ' ' + __( '(opens in a new tab)', 'oyen-writer' ) }</span>
						</a>
					</li>
				) ) }
			</ul>
		</section>
	);
}

export function Help() {
	return (
		<div className="abai-help">
			<TabHead title={ __( 'Help', 'oyen-writer' ) } sub={ __( 'Short videos, a connection check, and a direct line to us.', 'oyen-writer' ) } />
			<Lessons />
			<FeedbackForm />
			<Health />
			<Card>
				<CardBody>
					<h2 className="abai-h">{ __( 'How it works', 'oyen-writer' ) }</h2>
					<ol>
						<li>{ __( 'Each campaign is one subject for your blog: say what it is about, pick its style, schedule and money links (Campaigns tab).', 'oyen-writer' ) }</li>
						<li>{ __( 'We plan topics, write each article, check its quality and SEO, and create the images.', 'oyen-writer' ) }</li>
						<li>{ __( 'The finished article arrives on your site as a draft or a published post, with the SEO fields filled in and your Amazon or AdSense links if you set them up.', 'oyen-writer' ) }</li>
						<li>{ __( 'Home shows whether articles are on and what comes next. Articles → Coming next lists every upcoming article.', 'oyen-writer' ) }</li>
					</ol>
					<h2 className="abai-h">{ __( 'If something looks wrong', 'oyen-writer' ) }</h2>
					<ul>
						<li>{ __( 'Article did not arrive? Press Refresh on Home. Articles that cannot be pushed to your site are collected this way automatically.', 'oyen-writer' ) }</li>
						<li>{ __( 'Articles marked "Needs your review" did not meet our quality bar. They are saved as drafts and do not use your article allowance.', 'oyen-writer' ) }</li>
						<li>{ __( 'A security plugin or firewall blocking the WordPress REST API can stop instant delivery. Articles still arrive within about 15 minutes.', 'oyen-writer' ) }</li>
						<li>{ __( 'Seeing "could not get a valid response"? Reload the page. If it keeps happening, a PHP error or a caching or security plugin is interfering with your site; Tools → Site Health shows more.', 'oyen-writer' ) }</li>
					</ul>
					<p>
						<a href={ `${ SITE_URL }/docs` } target="_blank" rel="noopener noreferrer">{ __( 'Documentation', 'oyen-writer' ) }</a>{ ' · ' }
						<a href={ `${ SITE_URL }/contact` } target="_blank" rel="noopener noreferrer">{ __( 'Contact support', 'oyen-writer' ) }</a>
					</p>
				</CardBody>
			</Card>
		</div>
	);
}
