/**
 * Plans (0.5.0): the Oyen Writer plans, the same cards as the website. What you have and your next bill first; then the
 * Writer plans; "Running many sites?" links out. Every change to a live subscription shows Stripe's exact amount due
 * today before it is confirmed (preview endpoint). Prices come from billing.offer only (set by the service).
 * Orders are Writer-only: the plugin sends {writer_plan, interval} and the service leaves anything else on the
 * account's subscription as it is. Contract: docs/BILLING-CONTRACT.md.
 */
import { useEffect, useState } from '@wordpress/element';
import { Button, Modal, Notice } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, Loading, SITE_URL, TabHead, money, openTab, usePolling } from './common';

const WRITER_CARDS = [ 'starter', 'growth', 'pro' ];
const WRITER_BLURB = {
	starter: __( 'One blog, a fresh article about every 3 days.', 'oyen-writer' ),
	growth: __( 'A few blogs, new articles every day.', 'oyen-writer' ),
	pro: __( 'A small network of sites.', 'oyen-writer' ),
};
const NAMES = { starter: 'Starter', growth: 'Growth', pro: 'Pro', agency: 'Agency', scale: 'Scale' };

const per = ( iv ) => ( iv === 'yearly' ? __( '/year', 'oyen-writer' ) : __( '/mo', 'oyen-writer' ) );
const price = ( p, iv ) => ( p ? ( iv === 'yearly' ? p.yearly_usd : p.monthly_usd ) : 0 );
const onSale = ( p, iv ) => !! p && p.on_sale?.[ iv ] !== false;
const day = ( t ) => {
	if ( ! t ) {
		return '';
	}
	try {
		return new Intl.DateTimeFormat( undefined, { day: 'numeric', month: 'short', year: 'numeric' } ).format( new Date( t * 1000 ) );
	} catch ( e ) {
		return new Date( t * 1000 ).toLocaleDateString();
	}
};
const sitesText = ( n ) => ( n === 1 ? __( '1 site', 'oyen-writer' ) : sprintf( /* translators: %d: sites */ __( '%d sites', 'oyen-writer' ), n ) );

/** What the member has now and what the next bill is (always first, spec 5 + 8). */
function CurrentBill( { billing, offer, busy, onResume, onPortal, onCancel, onInterval } ) {
	const w = billing.writer;
	const iv = billing.interval || 'monthly';
	const pending = billing.cancel_at_period_end || w?.cancel_at_period_end;
	const title = w ? sprintf( /* translators: %s: plan */ __( 'Oyen Writer %s', 'oyen-writer' ), NAMES[ w.plan ] || w.plan ) : __( 'Free', 'oyen-writer' );
	const writerOffer = w && offer?.writer?.find( ( p ) => p.id === w.plan );
	const stripeBilled = !! w && w.source === 'stripe';
	return (
		<section className="abai-panel abai-bill" aria-labelledby="abai-h-bill">
			<div className="abai-bill__have">
				<p className="abai-eyebrow">{ __( 'Your plan', 'oyen-writer' ) }</p>
				<h2 id="abai-h-bill" className="abai-serif abai-bill__h">{ title }</h2>
				<ul className="abai-lines">
					<li>
						<div>
							<strong>{ w ? sprintf( /* translators: %s: plan */ __( 'Oyen Writer · %s', 'oyen-writer' ), NAMES[ w.plan ] || w.plan ) : __( 'Oyen Writer · Free', 'oyen-writer' ) }</strong>
							<span className="abai-lines__what">
								{ w && writerOffer ? sprintf( /* translators: 1: sites, 2: articles */ __( '%1$s · %2$s articles a month', 'oyen-writer' ), sitesText( writerOffer.sites ), Number( writerOffer.articles ).toLocaleString() ) : w ? '' : __( '1 free article', 'oyen-writer' ) }
								{ w?.cancel_at_period_end ? ' · ' + sprintf( /* translators: %s: date */ __( 'ends %s', 'oyen-writer' ), day( billing.period_end ) ) : '' }
								{ w && w.source !== 'stripe' ? ' · ' + ( w.source === 'admin' ? __( 'given by Oyen support', 'oyen-writer' ) : __( 'billed by the marketplace you bought it on', 'oyen-writer' ) ) : '' }
							</span>
						</div>
						<span className="abai-lines__price">{ w?.price_usd ? money( w.price_usd ) : w ? '—' : money( 0 ) }<small>{ w?.price_usd ? per( iv ) : '' }</small></span>
					</li>
				</ul>
			</div>
			<aside className="abai-bill__total" aria-label={ __( 'Next bill', 'oyen-writer' ) }>
				{ billing.next_bill ? (
					<>
						<p className="abai-eyebrow">{ sprintf( /* translators: %s: date */ __( 'Next bill · %s', 'oyen-writer' ), day( billing.next_bill.at ) ) }</p>
						<div className="abai-big">
							{ money( billing.next_bill.total_usd ) }
							<small> { per( iv ) }</small>
						</div>
						<p className="abai-muted abai-small">{ iv === 'yearly' ? __( 'Billed yearly, before tax', 'oyen-writer' ) : __( 'Billed monthly, before tax', 'oyen-writer' ) }</p>
					</>
				) : (
					<>
						<p className="abai-eyebrow">{ __( 'Next bill', 'oyen-writer' ) }</p>
						<div className="abai-big">{ money( 0 ) }</div>
						<p className="abai-muted abai-small">
							{ billing.cancel_at_period_end ? sprintf( /* translators: %s: date */ __( 'Your plan ends %s. Nothing renews.', 'oyen-writer' ), day( billing.period_end ) ) : __( 'Nothing to pay.', 'oyen-writer' ) }
						</p>
					</>
				) }
				{ billing.status === 'past_due' && <p className="abai-notice is-warn">{ __( 'Your last payment failed. Update your card to keep articles coming.', 'oyen-writer' ) }</p> }
				<div className="abai-btnrow">
					{ pending && stripeBilled && (
						<Button variant="primary" size="compact" onClick={ onResume } isBusy={ busy === 'resume' } disabled={ !! busy }>{ __( 'Keep my plan', 'oyen-writer' ) }</Button>
					) }
					{ billing.has_customer && (
						<Button variant="secondary" size="compact" onClick={ onPortal }>{ billing.status === 'past_due' ? __( 'Update card', 'oyen-writer' ) : __( 'Card and invoices', 'oyen-writer' ) }</Button>
					) }
					{ stripeBilled && ! billing.cancel_at_period_end && onInterval && (
						<Button variant="tertiary" size="compact" onClick={ onInterval }>{ iv === 'yearly' ? __( 'Pay monthly instead', 'oyen-writer' ) : __( 'Pay yearly instead', 'oyen-writer' ) }</Button>
					) }
					{ stripeBilled && ! billing.cancel_at_period_end && (
						<Button variant="tertiary" size="compact" isDestructive onClick={ onCancel }>{ __( 'Cancel…', 'oyen-writer' ) }</Button>
					) }
				</div>
			</aside>
		</section>
	);
}

/**
 * The timing rule (spec 8.4) read from a preview, tolerant of older services without the new fields:
 * upgrades are charged today (Stripe's exact amount), downgrades and yearly -> monthly start at the next renewal.
 */
export function timing( p, billing ) {
	if ( ! p ) {
		return null;
	}
	const renewal = p.effective === 'renewal' || ( p.effective === undefined && ! p.charge_now && p.action === 'update' );
	// The date the bill changes: the renewal (an upgrade starts today; its new price is billed from the renewal).
	const at = p.renews_at || ( renewal ? p.effective_at : null ) || billing.period_end || null;
	const after = p.at_renewal || p.now;
	const total = typeof p.new_total_usd === 'number' ? p.new_total_usd : after?.total_usd;
	const iv = p.new_interval || after?.interval || null;
	const today = renewal ? 0 : typeof p.due_today_usd === 'number' ? p.due_today_usd : null;
	// A mixed order (an upgrade today plus a removal at the renewal) lists each line with its own timing.
	const lines = ( p.changes || [] ).filter( ( c ) => c && c.label );
	return { renewal, at, total, iv, today, lines };
}

/** The confirm screen: Stripe's exact amount today, or the date the change starts. Nothing changes until confirmed. */
function ConfirmModal( { order, preview, loading, error, busy, billing, onConfirm, onClose, label } ) {
	const iv = order.interval;
	const t = timing( preview, billing );
	const unit = iv === 'yearly' ? __( '/year', 'oyen-writer' ) : __( '/mo', 'oyen-writer' );
	return (
		<Modal title={ label.title } onRequestClose={ onClose } className="abai-modal">
			<p className="abai-modal__lead">{ t && t.renewal ? ( label.leadLater ? sprintf( label.leadLater, day( t.at ) ) : label.lead ) : label.lead }</p>
			{ loading && <Loading label={ __( 'Asking Stripe for the exact amount…', 'oyen-writer' ) } /> }
			{ t && ! t.renewal && (
				<ul className="abai-lines is-box">
					<li className="is-simple">
						<span>{ __( 'You’ll pay today', 'oyen-writer' ) }<small className="abai-lines__what">{ __( 'for the rest of this billing period', 'oyen-writer' ) }</small></span>
						<span className="abai-lines__price">{ t.today === null ? __( 'shown by Stripe', 'oyen-writer' ) : money( t.today ) }</span>
					</li>
					{ t.total !== undefined && (
						<li className="is-simple">
							<span>{ sprintf( /* translators: %s: date */ __( 'Then from %s', 'oyen-writer' ), day( t.at ) ) }</span>
							<span className="abai-lines__price">{ money( t.total ) }{ t.iv === 'yearly' ? __( '/year', 'oyen-writer' ) : t.iv === 'monthly' ? __( '/mo', 'oyen-writer' ) : unit }</span>
						</li>
					) }
				</ul>
			) }
			{ t && t.renewal && (
				<ul className="abai-lines is-box">
					<li className="is-simple">
						<span>{ __( 'Today', 'oyen-writer' ) }<small className="abai-lines__what">{ __( 'nothing changes and nothing is charged', 'oyen-writer' ) }</small></span>
						<span className="abai-lines__price">{ money( 0 ) }</span>
					</li>
					<li className="is-simple">
						<span>{ sprintf( /* translators: %s: date */ __( 'From %s you’ll pay', 'oyen-writer' ), day( t.at ) ) }</span>
						<span className="abai-lines__price">{ money( t.total ) }{ t.iv === 'yearly' ? __( '/year', 'oyen-writer' ) : t.iv === 'monthly' ? __( '/mo', 'oyen-writer' ) : unit }</span>
					</li>
				</ul>
			) }
			{ t && t.lines.length > 1 && new Set( t.lines.map( ( c ) => c.effective ) ).size > 1 && (
				<ul className="abai-changelist">
					{ t.lines.map( ( c ) => (
						<li key={ c.what + c.label }>
							{ c.label } <span className="abai-muted">· { c.effective === 'now' ? __( 'today', 'oyen-writer' ) : sprintf( /* translators: %s: date */ __( 'from %s', 'oyen-writer' ), day( c.effective_at ) ) }</span>
						</li>
					) ) }
				</ul>
			) }
			{ t && t.renewal && <p className="abai-muted abai-small">{ __( 'You keep everything you have now until then. You can undo this change any time before that date.', 'oyen-writer' ) }</p> }
			{ t && ! t.renewal && <p className="abai-muted abai-small">{ __( 'Charged to your card on file now. No new checkout.', 'oyen-writer' ) }</p> }
			<ErrorNotice message={ error } />
			<div className="abai-btnrow is-end">
				<Button variant="secondary" onClick={ onClose } disabled={ busy }>{ __( 'Not now', 'oyen-writer' ) }</Button>
				<Button variant="primary" onClick={ onConfirm } isBusy={ busy } disabled={ busy || loading || ! preview || preview.action === 'none' }>
					{ t && ! t.renewal && t.today !== null ? sprintf( /* translators: 1: action, 2: amount */ __( '%1$s and pay %2$s', 'oyen-writer' ), label.verb, money( t.today ) ) : t && t.renewal ? sprintf( /* translators: %s: date */ __( 'Change from %s', 'oyen-writer' ), day( t.at ) ) : label.verb }
				</Button>
			</div>
		</Modal>
	);
}

/**
 * A change waiting for the next renewal (downgrade, removal, yearly -> monthly; billing.pending_change): what and when,
 * with Undo. Uses the service's own lines (changes[].label, renewal_line, site_warning); missing fields are skipped.
 * A whole-plan cancel is shown in the bill itself (Keep everything), not here.
 */
function PendingChange( { pending, billing, onUndo, busy } ) {
	if ( ! pending || pending.kind === 'cancel' ) {
		return null;
	}
	const at = day( pending.effective_at || billing.period_end );
	const lines = ( pending.changes || [] ).map( ( c ) => c.label ).filter( Boolean );
	const iv = pending.new_interval || billing.interval || 'monthly';
	const total = typeof pending.new_total_usd === 'number' ? pending.new_total_usd : pending.new_monthly_total_usd;
	return (
		<div className="abai-pending" role="status">
			<div>
				<b>{ sprintf( /* translators: %s: date */ __( 'Changes on %s', 'oyen-writer' ), at ) }</b>
				{ lines.length > 0 && <span>{ ': ' + lines.join( ', ' ) + '.' }</span> }
				<div className="abai-small">
					{ typeof total === 'number'
						? sprintf( /* translators: 1: date, 2: price */ __( 'From %1$s you’ll pay %2$s. Until then nothing changes.', 'oyen-writer' ), at, money( total ) + per( iv ) )
						: pending.renewal_line }
				</div>
				{ pending.site_warning && <div className="abai-small abai-pending__warn">{ pending.site_warning }</div> }
			</div>
			<Button variant="secondary" size="compact" onClick={ onUndo } isBusy={ busy } disabled={ busy }>{ __( 'Undo', 'oyen-writer' ) }</Button>
		</div>
	);
}

/** Cancel the Writer plan at the end of the period. Nothing stops today. */
function CancelModal( { billing, onClose, onDone } ) {
	const [ busy, setBusy ] = useState( false );
	const [ err, setErr ] = useState( '' );
	const end = day( billing.period_end );
	const go = async () => {
		setBusy( true );
		setErr( '' );
		try {
			await api.post( '/billing/cancel' );
			await onDone( sprintf( /* translators: %s: date */ __( 'Your plan ends on %s. You can change your mind until then.', 'oyen-writer' ), end ) );
		} catch ( e ) {
			setErr( errorMessage( e ) );
			setBusy( false );
		}
	};
	return (
		<Modal title={ __( 'Cancel your plan?', 'oyen-writer' ) } onRequestClose={ onClose } className="abai-modal">
			<p className="abai-modal__lead">{ sprintf( /* translators: %s: date */ __( 'Nothing stops today. Your plan runs until %s.', 'oyen-writer' ), end ) }</p>
			<p>{ sprintf( /* translators: %s: date */ __( 'From %s your account has no Oyen Writer plan. Every article already published stays on your site.', 'oyen-writer' ), end ) }</p>
			<ErrorNotice message={ err } />
			<div className="abai-btnrow is-end">
				<Button variant="secondary" onClick={ onClose } disabled={ busy }>{ __( 'Keep my plan', 'oyen-writer' ) }</Button>
				<Button variant="primary" isDestructive className="abai-btn-danger" onClick={ go } isBusy={ busy } disabled={ busy }>{ __( 'Cancel at the end of the period', 'oyen-writer' ) }</Button>
			</div>
		</Modal>
	);
}

export default function Plans( { status, refresh } ) {
	const billing = status.billing || {};
	const offer = billing.offer;
	const live = billing.status && billing.status !== 'none';
	const [ iv, setIv ] = useState( billing.interval || 'monthly' );
	const curWriter = billing.writer?.source === 'stripe' ? billing.writer.plan : null;
	const [ error, setError ] = useState( '' );
	const [ done, setDone ] = useState( '' );
	const [ busy, setBusy ] = useState( '' );
	const [ confirm, setConfirm ] = useState( null ); // { order, label, preview, loading, error }
	const [ cancelOpen, setCancelOpen ] = useState( false );
	const [ waiting, setWaiting ] = useState( false );
	const [ checkoutUrl, setCheckoutUrl ] = useState( '' );

	// Opening Plans asks the service once, not the 5-minute cache: someone who just finished checkout in Stripe and reloads must see
	// their plan, never "Choose Starter" again (they might pay twice).
	useEffect( () => {
		refresh( true );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// After the checkout tab opens, ask the service (not the cache) until the plan is active. Stops after 10 minutes.
	usePolling( () => refresh( true ), 5000, waiting && ! live, { onTimeout: () => setWaiting( false ) } );
	useEffect( () => {
		if ( waiting && live ) {
			setWaiting( false );
			setDone( __( 'Thank you! Your plan is active.', 'oyen-writer' ) );
		}
	}, [ waiting, live ] );

	if ( ! offer ) {
		return <Loading />;
	}

	const writerOffer = ( id ) => ( offer.writer || [] ).find( ( p ) => p.id === id );
	const marketplace = billing.writer && billing.writer.source !== 'stripe';
	const sameAsNow = ( o ) => live && ( o.writer_plan || null ) === curWriter && o.interval === ( billing.interval || 'monthly' ) && ! billing.cancel_at_period_end;

	/** Place an order: Stripe Checkout (new subscription) or, for a live one, preview first and confirm. */
	const order = async ( o, label ) => {
		setError( '' );
		setDone( '' );
		if ( ! billing.open ) {
			return;
		}
		if ( ! live ) {
			setBusy( o.writer_plan );
			try {
				const r = await api.post( '/billing/checkout', o );
				if ( r.url ) {
					setCheckoutUrl( openTab( r.url ) ? '' : r.url );
					setWaiting( true );
				} else {
					await refresh( true );
				}
			} catch ( e ) {
				setError( errorMessage( e ) );
			}
			setBusy( '' );
			return;
		}
		setConfirm( { order: o, label, preview: null, loading: true, error: '' } );
		try {
			const p = await api.post( '/billing/preview', o );
			setConfirm( ( c ) => c && { ...c, preview: p, loading: false } );
		} catch ( e ) {
			setConfirm( ( c ) => c && { ...c, loading: false, error: errorMessage( e ) } );
		}
	};
	const confirmOrder = async () => {
		setBusy( 'confirm' );
		setConfirm( ( c ) => ( { ...c, error: '' } ) );
		try {
			await api.post( '/billing/checkout', confirm.order );
			await refresh( true );
			const t = timing( confirm.preview, billing );
			setDone( t && t.renewal ? sprintf( /* translators: 1: date, 2: price */ __( 'Done. From %1$s you’ll pay %2$s. Until then nothing changes.', 'oyen-writer' ), day( t.at ), money( t.total ) + per( t.iv || confirm.order.interval ) ) : confirm.label.done );
			setConfirm( null );
		} catch ( e ) {
			const msg = errorMessage( e );
			setConfirm( ( c ) => ( { ...c, error: msg } ) );
		}
		setBusy( '' );
	};
	const resume = async () => {
		setBusy( 'resume' );
		setError( '' );
		try {
			await api.post( '/billing/resume' );
			await refresh( true );
			setDone( __( 'Your plan continues as before.', 'oyen-writer' ) );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( '' );
	};
	const undoPending = async () => {
		setBusy( 'undo' );
		setError( '' );
		try {
			await api.post( '/billing/pending/cancel' );
			await refresh( true );
			setDone( __( 'Done. Your plan stays as it is.', 'oyen-writer' ) );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( '' );
	};
	const portal = async () => {
		setError( '' );
		try {
			const r = await api.post( '/billing/portal' );
			if ( ! openTab( r.url ) ) {
				setCheckoutUrl( r.url );
			}
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
	};
	const switchInterval = () => {
		const to = ( billing.interval || 'monthly' ) === 'yearly' ? 'monthly' : 'yearly';
		order(
			{ writer_plan: curWriter, interval: to },
			{
				title: to === 'yearly' ? __( 'Pay yearly instead?', 'oyen-writer' ) : __( 'Pay monthly instead?', 'oyen-writer' ),
				lead: __( 'Your plan moves to the new billing period.', 'oyen-writer' ),
				verb: __( 'Switch', 'oyen-writer' ),
				done: to === 'yearly' ? __( 'You now pay yearly.', 'oyen-writer' ) : __( 'You now pay monthly.', 'oyen-writer' ),
			}
		);
	};

	/** The button on a Writer card, for every situation. */
	const writerButton = ( id ) => {
		const o = { writer_plan: id, interval: iv };
		const p = writerOffer( id );
		const name = NAMES[ id ];
		if ( sameAsNow( o ) ) {
			return <Button variant="secondary" disabled className="abai-btn-block">{ __( 'Your current plan', 'oyen-writer' ) }</Button>;
		}
		if ( ! billing.open ) {
			return <Button variant="secondary" disabled className="abai-btn-block">{ __( 'Opens soon', 'oyen-writer' ) }</Button>;
		}
		if ( marketplace ) {
			return <Button variant="secondary" disabled className="abai-btn-block">{ __( 'Billed elsewhere', 'oyen-writer' ) }</Button>;
		}
		if ( ! onSale( p, iv ) ) {
			return <Button variant="secondary" disabled className="abai-btn-block">{ __( 'Not available yet', 'oyen-writer' ) }</Button>;
		}
		let label;
		if ( curWriter === id ) {
			label = iv === 'yearly' ? __( 'Switch to yearly', 'oyen-writer' ) : __( 'Switch to monthly', 'oyen-writer' );
		} else {
			label = live ? sprintf( /* translators: %s: plan */ __( 'Switch to %s', 'oyen-writer' ), name ) : sprintf( /* translators: %s: plan */ __( 'Choose %s', 'oyen-writer' ), name );
		}
		return (
			<Button
				variant={ id === 'starter' && ! live ? 'primary' : curWriter && curWriter !== id ? 'secondary' : 'primary' }
				className="abai-btn-block"
				isBusy={ busy === id }
				disabled={ !! busy }
				onClick={ () =>
					order( o, {
						title: sprintf( /* translators: %s: plan */ __( 'Switch to %s?', 'oyen-writer' ), name ),
						lead: sprintf(
							/* translators: 1: sites, 2: articles */
							__( 'You get %1$s and %2$s articles a month right away.', 'oyen-writer' ),
							sitesText( p.sites ),
							Number( p.articles ).toLocaleString()
						),
						// For a change that waits for the renewal (spec 8.4); %s is the date, filled in by the confirm screen.
						leadLater: sprintf(
							/* translators: 1: sites, 2: articles; %%s stays: the date */
							__( 'From %%s you get %1$s and %2$s articles a month.', 'oyen-writer' ),
							sitesText( p.sites ),
							Number( p.articles ).toLocaleString()
						),
						verb: label,
						done: sprintf( /* translators: %s: plan */ __( 'Done. You are on %s now.', 'oyen-writer' ), name ),
					} )
				}
			>
				{ label }
			</Button>
		);
	};

	return (
		<div className="abai-plans">
			<TabHead title={ __( 'Plans', 'oyen-writer' ) } sub={ __( 'What you have, what you will pay next, and how to change it.', 'oyen-writer' ) } watch={ live ? 'plansPaid' : 'plansNew' } />
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			{ done && (
				<Notice status="success" onRemove={ () => setDone( '' ) }>
					{ done }
				</Notice>
			) }
			{ ! billing.open && (
				<Notice status="info" isDismissible={ false }>
					{ __( 'Plan changes are paused for a short while. Your plan keeps working, and you can still cancel.', 'oyen-writer' ) }
				</Notice>
			) }
			{ ( waiting || checkoutUrl ) && (
				<Notice status="info" isDismissible={ ! waiting } onRemove={ () => setCheckoutUrl( '' ) }>
					{ checkoutUrl ? (
						<>
							{ __( 'Your browser blocked the new tab.', 'oyen-writer' ) }{ ' ' }
							<a href={ checkoutUrl } target="_blank" rel="noopener noreferrer" onClick={ () => setCheckoutUrl( '' ) }>{ __( 'Open the secure Stripe page', 'oyen-writer' ) }</a>
						</>
					) : (
						__( 'Finish checking out in the new tab. This page updates by itself once your payment goes through.', 'oyen-writer' )
					) }
				</Notice>
			) }

			<PendingChange pending={ billing.pending_change } billing={ billing } busy={ busy === 'undo' } onUndo={ undoPending } />
			<CurrentBill billing={ billing } offer={ offer } busy={ busy } onResume={ resume } onPortal={ portal } onCancel={ () => setCancelOpen( true ) } onInterval={ live && billing.open ? switchInterval : null } />

			<div className="abai-section-h">
				<div>
					<h2>{ live ? __( 'Change your plan', 'oyen-writer' ) : __( 'Articles from', 'oyen-writer' ) + ' ' + money( price( writerOffer( 'starter' ), 'monthly' ) ) }</h2>
					<p className="abai-muted abai-small">{ __( 'Cancel any time; your posts stay.', 'oyen-writer' ) }</p>
				</div>
				<div className="abai-seg" role="group" aria-label={ __( 'Billing period', 'oyen-writer' ) }>
					<button type="button" aria-pressed={ iv === 'monthly' } onClick={ () => setIv( 'monthly' ) }>{ __( 'Monthly', 'oyen-writer' ) }</button>
					<button type="button" aria-pressed={ iv === 'yearly' } onClick={ () => setIv( 'yearly' ) }>
						{ __( 'Yearly', 'oyen-writer' ) } <span className="abai-seg__save">{ __( '2 months free', 'oyen-writer' ) }</span>
					</button>
				</div>
			</div>
			{ marketplace && (
				<Notice status="info" isDismissible={ false }>
					{ billing.writer.source === 'admin' ? __( 'Your articles plan was given by Oyen support, so it is not changed here. Contact us to change it.', 'oyen-writer' ) : __( 'Your articles plan is billed by the marketplace you bought it on. Manage it there, or contact us to move it to Oyen billing.', 'oyen-writer' ) }
				</Notice>
			) }
			<div className="abai-plancards">
				{ WRITER_CARDS.map( ( id ) => {
					const p = writerOffer( id );
					if ( ! p ) {
						return null;
					}
					const current = curWriter === id;
					return (
						<section key={ id } className={ 'abai-plancard' + ( current ? ' is-current' : id === 'starter' && ! live ? ' is-popular' : '' ) } aria-labelledby={ 'abai-w-' + id }>
							{ current ? <span className="abai-chip is-ink abai-plancard__badge">{ __( 'Your plan', 'oyen-writer' ) }</span> : id === 'starter' && ! live && <span className="abai-chip is-accent abai-plancard__badge">{ __( 'Start here', 'oyen-writer' ) }</span> }
							<h3 id={ 'abai-w-' + id }>{ NAMES[ id ] }</h3>
							<p className="abai-muted abai-small">{ WRITER_BLURB[ id ] }</p>
							<p className="abai-plancard__price" aria-live="polite">
								{ money( price( p, iv ) ) }
								<small>{ per( iv ) }</small>
							</p>
							<ul className="abai-plancard__facts">
								<li>
									<b>{ Number( p.articles ).toLocaleString() }</b> { __( 'articles a month', 'oyen-writer' ) }
								</li>
								<li>{ p.sites === 1 ? __( '1 site', 'oyen-writer' ) : sprintf( /* translators: %d: sites */ __( 'Up to %d sites', 'oyen-writer' ), p.sites ) }</li>
								<li>{ __( 'Images, SEO and a quality check on every article', 'oyen-writer' ) }</li>
								<li>{ __( 'Articles written and delivered on your days', 'oyen-writer' ) }</li>
							</ul>
							{ writerButton( id ) }
						</section>
					);
				} ) }
			</div>
			<p className="abai-muted abai-small abai-many">
				{ __( 'Running many sites?', 'oyen-writer' ) }{ ' ' }
				<a href={ SITE_URL + '/pricing#many-h' } target="_blank" rel="noopener noreferrer">{ __( 'See Agency and Scale plans (50+ sites)', 'oyen-writer' ) }</a>
				{ ' · ' }
				{ __( 'Agency plans are managed from your dashboard (account menu, top right).', 'oyen-writer' ) }
			</p>

			<section className="abai-free">
				<h3>{ __( 'Without a plan', 'oyen-writer' ) }</h3>
				<p className="abai-muted abai-small">{ __( 'You keep your free article and every article already published. Secure payment by Stripe; card and invoices are on Stripe’s page.', 'oyen-writer' ) }</p>
			</section>

			{ confirm && <ConfirmModal { ...confirm } busy={ busy === 'confirm' } billing={ billing } onConfirm={ confirmOrder } onClose={ () => setConfirm( null ) } /> }
			{ cancelOpen && (
				<CancelModal
					billing={ billing }
					onClose={ () => setCancelOpen( false ) }
					onDone={ async ( msg ) => {
						await refresh( true );
						setCancelOpen( false );
						setDone( msg );
					} }
				/>
			) }
		</div>
	);
}
