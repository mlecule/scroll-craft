/**
 * Scroll Craft: live preview, the part that runs INSIDE the sandboxed preview frame.
 *
 * The frame holds the real engine and the real plugin CSS. The editor sends it the HTML the PHP renderer produced
 * (so the preview is the published markup, not an approximation) and a scroll position from 0 to 1; the engine
 * is driven with api.seek(), so it draws exactly what a visitor would see at that point.
 * The frame is sandboxed without same-origin access: it can only exchange messages with the editor.
 */
( function () {
	'use strict';
	var mount = document.getElementById( 'sc-mount' );
	var api = null;
	var pos = 0.5;
	var motion = 'auto';
	var media = {};

	/* This frame has no origin, so the engine's fetch of a scroll video would be blocked. The editor sends the bytes; play them from a local blob. */
	function useLocalVideos( root ) {
		[ 'data-sc-src', 'data-sc-src-mobile' ].forEach( function ( attr ) {
			Array.prototype.forEach.call( root.querySelectorAll( '[' + attr + ']' ), function ( v ) {
				var u = v.getAttribute( attr );
				if ( media[ u ] ) { v.setAttribute( attr, media[ u ] ); }
			} );
		} );
	}

	function post( type, extra ) {
		var m = { sc: 'preview-frame', type: type };
		if ( extra ) { for ( var k in extra ) { if ( Object.prototype.hasOwnProperty.call( extra, k ) ) { m[ k ] = extra[ k ]; } } }
		parent.postMessage( m, '*' );
	}

	/* Same rule as frontend.js: the scroll length of the device this frame is currently sized as. */
	function applySpan( root ) {
		var w = window.innerWidth;
		var m = parseInt( root.getAttribute( 'data-sc-bp-mobile' ), 10 ) || 0;
		var t = parseInt( root.getAttribute( 'data-sc-bp-tablet' ), 10 ) || 0;
		var d = m && w <= m ? 'mobile' : t && w <= t ? 'tablet' : 'desktop';
		var v = root.getAttribute( 'data-sc-span-' + d );
		var pin = root.querySelector( '[data-sc-act="pin"],[data-sc-act="pan"]' );
		if ( v && pin ) { pin.setAttribute( 'data-sc-span', v ); }
	}

	function destroy() {
		if ( api ) { try { api.destroy(); } catch ( e ) { /* already gone */ } }
		api = null;
	}

	function show( html ) {
		destroy();
		mount.innerHTML = html || '';
		useLocalVideos( mount );
		var root = mount.querySelector( '.sc-root' );
		var SC = window.ScrollCraft;
		if ( ! root || ! SC || typeof SC.mount !== 'function' ) { post( 'state', { mounted: false } ); return; }
		try {
			applySpan( root );
			api = SC.mount( root );
			if ( api && typeof api.seek === 'function' ) { api.seek( pos ); }
			post( 'state', { mounted: true } );
		} catch ( e ) {
			post( 'state', { mounted: false, error: String( e && e.message || e ) } );
		}
	}

	window.addEventListener( 'message', function ( e ) {
		if ( e.source !== parent ) { return; }
		var d = e.data;
		if ( ! d || d.sc !== 'preview' ) { return; }
		if ( typeof d.p === 'number' && d.p >= 0 && d.p <= 1 ) { pos = d.p; }
		if ( d.type === 'media' && typeof d.url === 'string' && d.buf instanceof ArrayBuffer ) {
			if ( ! media[ d.url ] ) { media[ d.url ] = URL.createObjectURL( new Blob( [ d.buf ], { type: /\.webm(\?|$)/i.test( d.url ) ? 'video/webm' : 'video/mp4' } ) ); }
		} else if ( d.type === 'html' && typeof d.html === 'string' ) { show( d.html ); }
		else if ( d.type === 'seek' && api && typeof api.seek === 'function' ) { api.seek( pos ); }
		else if ( d.type === 'motion' && window.ScrollCraft && typeof window.ScrollCraft.setMotion === 'function' ) {
			motion = d.value === 'off' ? 'off' : 'auto';
			window.ScrollCraft.setMotion( motion );
		}
	} );

	post( 'ready' );
}() );
