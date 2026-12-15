/**
 * Scroll Craft: Elementor editor panel (timeline, library, canvas bridge).
 *
 * Loaded only inside the Elementor editor. Uses Elementor's public editor APIs:
 *  - elementor.addControlView() for two UI controls (they store nothing);
 *  - $e.run( 'document/elements/settings' | 'document/repeater/*' ) for every edit,
 *    which is what makes each change one undo/redo step in Elementor's history;
 *  - container.repeaters / container.settings to read the widget's own data.
 * The timeline never owns data: the widget's settings are the single source of truth,
 * the same ones the server turns into a scene.
 *
 * Preview: scrubbing the playhead mounts the CANONICAL engine on that one widget in
 * the preview frame and scrolls the frame to the matching position. There is no
 * second animation implementation. A visible "Stop previewing" control (and leaving
 * the panel) always returns the widget to its static, easy-to-edit state.
 */
( function ( $ ) {
	'use strict';

	var cfg = window.ScrollCraftEditor || { rest: '', nonce: '', i18n: {} };
	var t = cfg.i18n;

	// ---------------------------------------------------------------- helpers.
	function rest( path, method, data ) {
		return fetch( cfg.rest + path, {
			method: method || 'GET',
			credentials: 'same-origin',
			headers: { 'X-WP-Nonce': cfg.nonce, 'Content-Type': 'application/json' },
			body: data === undefined ? undefined : JSON.stringify( data ),
		} ).then( function ( r ) {
			return r.json().catch( function () { return {}; } ).then( function ( j ) {
				if ( ! r.ok ) { throw j; }
				return j;
			} );
		} );
	}
	function errText( e ) {
		if ( e && e.errors && e.errors.length ) {
			return e.errors.slice( 0, 5 ).map( function ( x ) { return ( x.path ? x.path + ': ' : '' ) + x.message; } ).join( ' · ' );
		}
		return ( e && e.message ) || t.failed;
	}
	function el( tag, attrs, kids ) {
		var n = document.createElement( tag );
		Object.keys( attrs || {} ).forEach( function ( k ) {
			if ( k === 'text' ) { n.textContent = attrs[ k ]; } else if ( k === 'class' ) { n.className = attrs[ k ]; } else if ( attrs[ k ] !== false && attrs[ k ] != null ) { n.setAttribute( k, attrs[ k ] === true ? '' : attrs[ k ] ); }
		} );
		( kids || [] ).forEach( function ( c ) { if ( c ) { n.appendChild( c ); } } );
		return n;
	}
	function previewWin() {
		var f = window.elementor && elementor.$preview && elementor.$preview[ 0 ];
		return f && f.contentWindow;
	}
	function deviceMode() {
		var m = 'desktop';
		try { m = elementor.channels.deviceMode.request( 'currentMode' ); } catch ( e ) { /* older Elementor */ }
		return m === 'tablet' || m === 'mobile' ? m : 'desktop';
	}
	function download( name, type, text ) {
		var a = document.createElement( 'a' );
		var url = URL.createObjectURL( new Blob( [ text ], { type: type } ) );
		a.href = url;
		a.download = name;
		document.body.appendChild( a );
		a.click();
		setTimeout( function () { URL.revokeObjectURL( url ); a.remove(); }, 1000 );
	}
	function size( v ) {
		var n = v && typeof v === 'object' ? parseFloat( v.size ) : parseFloat( v );
		return isFinite( n ) ? n : null;
	}
	function pctObj( f ) { return { unit: '%', size: Math.round( f * 100 ) }; }

	/* Only these tags and attributes ever come from the server's thumbnail; anything else is dropped. */
	function safeSvg( markup ) {
		var doc = new DOMParser().parseFromString( String( markup ), 'image/svg+xml' );
		var src = doc.documentElement;
		if ( ! src || src.nodeName !== 'svg' || doc.querySelector( 'parsererror' ) ) { return null; }
		var NS = 'http://www.w3.org/2000/svg';
		var out = document.createElementNS( NS, 'svg' );
		[ 'viewBox', 'role', 'aria-hidden', 'focusable' ].forEach( function ( a ) { if ( src.hasAttribute( a ) ) { out.setAttribute( a, src.getAttribute( a ) ); } } );
		Array.prototype.forEach.call( src.children, function ( r ) {
			if ( r.nodeName !== 'rect' ) { return; }
			var n = document.createElementNS( NS, 'rect' );
			[ 'x', 'y', 'width', 'height', 'rx', 'fill', 'fill-opacity' ].forEach( function ( a ) {
				var v = r.getAttribute( a );
				if ( v !== null && /^[#0-9a-zA-Z.\-]{1,12}$/.test( v ) ) { n.setAttribute( a, v ); }
			} );
			out.appendChild( n );
		} );
		return out;
	}

	function item( container, i ) {
		var rep = container.repeaters && container.repeaters.layers;
		return rep && rep.children ? rep.children[ i ] : null;
	}
	function run( command, args ) { return window.$e.run( command, args ); }
	function setItem( container, i, settings ) {
		var c = item( container, i );
		if ( c ) { run( 'document/elements/settings', { container: c, settings: settings } ); }
	}

	// The preview-side script registers itself here (see elementor.js) to be told about selection.
	window.ScrollCraftBridge = window.ScrollCraftBridge || { views: {} };

	// ------------------------------------------------------------ timeline view.
	function rowsOf( container ) {
		var coll = container.settings.get( 'layers' );
		var models = coll && coll.models ? coll.models : [];
		return models.map( function ( m, i ) {
			var a = size( m.get( 'appears_at' ) );
			var d = size( m.get( 'disappears_at' ) );
			var txt = ( m.get( 'layer_text' ) || '' ).trim();
			if ( ! txt && m.get( 'layer_type' ) === 'image' ) { txt = ( t.timeline && t.timeline.picture ) || 'Picture'; }
			return {
				type: m.get( 'layer_type' ) || 'text',
				name: m.get( 'layer_name' ) || '',
				label: txt.length > 24 ? txt.slice( 0, 24 ) + '…' : txt,
				from: a === null ? window.ScrollCraftTimeline.autoFrom( i ) : Math.min( 0.95, a / 100 ),
				to: d && d > 0 ? d / 100 : null,
				hidden: m.get( 'layer_hidden' ) === 'yes',
			};
		} );
	}
	function spanKey( dev ) { return dev === 'tablet' ? 'scroll_length_tablet' : ( dev === 'mobile' ? 'scroll_length_mobile' : 'scroll_length' ); }
	function spanOf( container, dev ) {
		var v = parseFloat( container.settings.get( 'scroll_length' ) ) || 3;
		if ( dev === 'desktop' ) { return v; }
		var tb = parseFloat( container.settings.get( 'scroll_length_tablet' ) ) || v;
		if ( dev === 'tablet' ) { return tb; }
		return parseFloat( container.settings.get( 'scroll_length_mobile' ) ) || tb;
	}

	function scrubbing() {
		var w = previewWin();
		return w && w.ScrollCraftWP && w.ScrollCraftWP.scrub;
	}
	function rootOf( container ) {
		var v = container.view && container.view.el;
		return v ? v.querySelector( '.sc-root' ) : null;
	}
	function startOrMoveScrub( container, p ) {
		var w = previewWin();
		var root = rootOf( container );
		if ( ! w || ! root || ! w.ScrollCraftWP || ! w.ScrollCraftWP.api ) { return; }
		w.ScrollCraftWP.scrub = { id: container.id, p: p };
		w.ScrollCraftWP.api.scrubTo( root, p );
	}
	function stopScrub( container ) {
		var w = previewWin();
		if ( ! w || ! w.ScrollCraftWP ) { return; }
		var was = w.ScrollCraftWP.scrub;
		w.ScrollCraftWP.scrub = null;
		if ( was && container && container.render ) { container.render(); }
	}

	function highlight( container, index ) {
		var root = rootOf( container );
		if ( ! root ) { return; }
		Array.prototype.forEach.call( root.querySelectorAll( '[data-sc-selected]' ), function ( n ) { n.removeAttribute( 'data-sc-selected' ); } );
		var map = ( root.getAttribute( 'data-sc-map' ) || '' ).split( ',' ).filter( Boolean ).map( Number );
		var k = map.indexOf( index );
		var cues = root.querySelectorAll( '[data-sc-cue]' );
		if ( k > -1 && cues[ k ] ) { cues[ k ].setAttribute( 'data-sc-selected', '1' ); }
	}

	function registerViews() {
		var Base = elementor.modules.controls.Base;

		// UI controls extend the plain base view (the data view's "ready" event does not fire for them), so build in onRender.
		var TimelineView = Base.extend( {
			onRender: function () {
				Base.prototype.onRender.apply( this, arguments );
				var view = this;
				var container = this.options.container || this.container;
				this.sc = { container: container, dead: false, hash: '', selected: 0 };
				var host = this.$el.find( '.sc-el-timeline__host' )[ 0 ];
				var tools = this.$el.find( '.sc-el-timeline__tools' )[ 0 ];
				if ( ! host || ! container || ! window.ScrollCraftTimeline ) { return; }

				var tl = window.ScrollCraftTimeline.create( host, {
					layers: rowsOf( container ), span: spanOf( container, deviceMode() ), device: deviceMode(), i18n: t.timeline,
					onSeek: function ( p ) { startOrMoveScrub( container, p ); view.showStop(); },
					onSelect: function ( i ) { view.sc.selected = i; highlight( container, i ); },
					onDevice: function ( d ) { try { elementor.changeDeviceMode( d ); } catch ( e ) { /* ignore */ } },
					onChange: function ( ch, final ) {
						if ( ! final && ch.kind === 'timing' ) { return; }
						if ( ch.kind === 'timing' ) {
							setItem( container, ch.index, { appears_at: pctObj( ch.from ), disappears_at: ch.to === null ? { unit: '%', size: 0 } : pctObj( ch.to ) } );
						} else if ( ch.kind === 'hidden' ) {
							setItem( container, ch.index, { layer_hidden: ch.hidden ? 'yes' : '' } );
						} else if ( ch.kind === 'name' ) {
							setItem( container, ch.index, { layer_name: ch.name } );
						} else if ( ch.kind === 'move' ) {
							run( 'document/repeater/move', { container: container, name: 'layers', sourceIndex: ch.index, targetIndex: ch.to } );
						} else if ( ch.kind === 'duplicate' ) {
							run( 'document/repeater/duplicate', { container: container, name: 'layers', index: ch.index } );
						} else if ( ch.kind === 'delete' ) {
							run( 'document/repeater/remove', { container: container, name: 'layers', index: ch.index } );
						} else if ( ch.kind === 'span' ) {
							var s = {};
							s[ spanKey( deviceMode() ) ] = ch.value;
							run( 'document/elements/settings', { container: container, settings: s } );
						}
					},
				} );
				this.sc.tl = tl;
				this.sc.stopBtn = el( 'button', { type: 'button', class: 'elementor-button sc-el-stop', text: t.stopPreview, hidden: true } );
				this.sc.stopBtn.addEventListener( 'click', function () { stopScrub( container ); view.showStop(); } );
				this.sc.note = el( 'p', { class: 'sc-el-note', text: t.previewing, hidden: true, role: 'status' } );
				tools.appendChild( this.sc.note );
				tools.appendChild( this.sc.stopBtn );

				window.ScrollCraftBridge.views[ container.id ] = { select: function ( i ) { view.sc.selected = i; tl.update( { selected: i } ); highlight( container, i ); } };

				// One cheap poll keeps the timeline in step with everything that can change the data:
				// edits in the list below, undo and redo, presets, duplicate and delete. It only redraws on a real change.
				this.sc.timer = setInterval( function () { view.sync(); }, 500 );
				this.sc.onDevice = function () { view.sync( true ); };
				try { elementor.channels.deviceMode.on( 'change', this.sc.onDevice ); } catch ( e ) { /* ignore */ }
			},
			sync: function ( force ) {
				var s = this.sc;
				if ( ! s || s.dead || ! s.container.settings ) { return; }
				var dev = deviceMode();
				var rows = rowsOf( s.container );
				var h = JSON.stringify( [ rows, spanOf( s.container, dev ), dev ] );
				if ( h === s.hash && ! force ) { return; }
				s.hash = h;
				s.tl.update( { layers: rows, span: spanOf( s.container, dev ), device: dev } );
			},
			showStop: function () {
				var on = !! scrubbing();
				this.sc.stopBtn.hidden = ! on;
				this.sc.note.hidden = ! on;
			},
			onBeforeDestroy: function () {
				var s = this.sc;
				if ( ! s ) { return; }
				s.dead = true;
				clearInterval( s.timer );
				try { elementor.channels.deviceMode.off( 'change', s.onDevice ); } catch ( e ) { /* ignore */ }
				delete window.ScrollCraftBridge.views[ s.container.id ];
				// Leaving the panel must never leave a pinned preview behind.
				stopScrub( s.container );
				if ( s.tl ) { s.tl.destroy(); }
			},
		} );

		var LibraryView = Base.extend( {
			onRender: function () {
				Base.prototype.onRender.apply( this, arguments );
				var container = this.options.container || this.container;
				var host = this.$el.find( '.sc-el-library' )[ 0 ];
				if ( host && container ) { buildLibrary( host, container ); }
			},
		} );

		elementor.addControlView( 'scroll_craft_timeline', TimelineView );
		elementor.addControlView( 'scroll_craft_library', LibraryView );
	}

	// ------------------------------------------------------------------ library.
	function currentSettings( container ) {
		var s = container.settings.toJSON( { remove: [ 'default' ] } );
		// Global colours are stored as references; the rendered section carries the resolved colours.
		var root = rootOf( container );
		var w = previewWin();
		if ( root && w ) {
			var cs = w.getComputedStyle( root );
			[ [ 'color_canvas', '--sc-canvas' ], [ 'color_ink', '--sc-ink' ], [ 'color_accent', '--sc-accent' ] ].forEach( function ( p ) {
				var v = cs.getPropertyValue( p[ 1 ] ).trim();
				if ( /^#[0-9a-f]{6}$/i.test( v ) ) { s[ p[ 0 ] ] = v; }
			} );
		}
		return s;
	}
	function applySettings( container, incoming, needs ) {
		var cur = container.settings;
		var s = Object.assign( {}, incoming );
		var wants = {};
		( needs || [] ).forEach( function ( n ) { wants[ n.role ] = true; } );
		// A picture or video already chosen is kept when the new content wants the same kind.
		var img = cur.get( 'bg_image' );
		var vid = cur.get( 'bg_video' );
		if ( s.bg_type === 'color' && cur.get( 'bg_type' ) === 'image' && img && img.id && wants[ 'background.image' ] ) { s.bg_type = 'image'; s.bg_image = img; }
		if ( s.bg_type === 'color' && cur.get( 'bg_type' ) === 'video' && vid && vid.id && wants[ 'background.video' ] ) {
			s.bg_type = 'video'; s.bg_video = vid;
			var po = cur.get( 'bg_poster' );
			if ( po && po.id ) { s.bg_poster = po; }
		}
		if ( ! s.section_label && cur.get( 'section_label' ) ) { s.section_label = cur.get( 'section_label' ); }
		// The repeater is replaced as a whole, in one undoable step.
		run( 'document/elements/settings', { container: container, settings: s } );
	}

	function thumb( p ) {
		var box = el( 'div', { class: 'sc-el-preset__thumb' } );
		var svg = safeSvg( p.thumbnail );
		if ( svg ) { box.appendChild( svg ); }
		return box;
	}

	function buildLibrary( host, container ) {
		var msg = el( 'p', { class: 'sc-el-note', role: 'status', hidden: true } );
		var listBox = el( 'div' );
		function say( text ) { msg.textContent = text; msg.hidden = ! text; }
		function fail( e ) { say( errText( e ) ); }

		function card( p ) {
			var actions = el( 'div', { class: 'sc-el-preset__actions' } );
			var use = el( 'button', { type: 'button', class: 'elementor-button elementor-button-success', text: t.use } );
			use.addEventListener( 'click', function () {
				rest( '/elementor/settings', 'POST', { preset_id: p.id } ).then( function ( r ) {
					applySettings( container, r.settings, p.needs );
					say( p.needs && p.needs.length ? t.applied + ' ' + t.needs + ' ' + p.needs.map( function ( n ) { return n.label; } ).join( '; ' ) : t.applied );
				} ).catch( fail );
			} );
			actions.appendChild( use );
			var dup = el( 'button', { type: 'button', class: 'elementor-button', text: t.duplicate } );
			dup.addEventListener( 'click', function () { rest( '/presets/' + p.id + '/duplicate', 'POST' ).then( refresh ).catch( fail ); } );
			actions.appendChild( dup );
			if ( ! p.builtin && p.can_edit ) {
				var rn = el( 'button', { type: 'button', class: 'elementor-button', text: t.rename } );
				rn.addEventListener( 'click', function () {
					var n = window.prompt( t.rename, p.name );
					if ( n ) { rest( '/presets/' + p.id, 'POST', { name: n } ).then( refresh ).catch( fail ); }
				} );
				actions.appendChild( rn );
			}
			if ( ! p.builtin && p.can_delete ) {
				var del = el( 'button', { type: 'button', class: 'elementor-button elementor-button-danger', text: t.delete } );
				del.addEventListener( 'click', function () {
					if ( window.confirm( t.confirmDelete ) ) { rest( '/presets/' + p.id, 'DELETE' ).then( refresh ).catch( fail ); }
				} );
				actions.appendChild( del );
			}
			return el( 'li', { class: 'sc-el-preset', 'data-preset': p.id }, [
				thumb( p ),
				el( 'strong', { text: p.name } ),
				el( 'span', { class: 'sc-el-preset__desc', text: p.description } ),
				p.needs && p.needs.length ? el( 'em', { class: 'sc-el-preset__desc', text: t.needs + ' ' + p.needs.map( function ( n ) { return n.label; } ).join( '; ' ) } ) : null,
				actions,
			] );
		}

		function refresh() {
			Promise.all( [ rest( '/presets' ), rest( '/scenes' ) ] ).then( function ( res ) {
				listBox.innerHTML = '';
				listBox.appendChild( el( 'h4', { text: t.presetsTitle } ) );
				listBox.appendChild( el( 'p', { text: t.presetsIntro } ) );
				listBox.appendChild( el( 'ul', { class: 'sc-el-presets' }, res[ 0 ].builtin.map( card ) ) );
				listBox.appendChild( el( 'h4', { text: t.yours } ) );
				listBox.appendChild( res[ 0 ].user.length ? el( 'ul', { class: 'sc-el-presets' }, res[ 0 ].user.map( card ) ) : el( 'p', { text: t.noneYet } ) );

				var sel = el( 'select', { 'aria-label': t.savedScenes } );
				sel.appendChild( el( 'option', { value: '', text: '…' } ) );
				res[ 1 ].scenes.forEach( function ( s ) { sel.appendChild( el( 'option', { value: String( s.id ), text: s.title + ( s.status === 'publish' ? '' : ' (' + s.status + ')' ) } ) ); } );
				var load = el( 'button', { type: 'button', class: 'elementor-button', text: t.loadScene } );
				load.addEventListener( 'click', function () {
					if ( ! sel.value ) { return; }
					rest( '/elementor/settings', 'POST', { scene_id: parseInt( sel.value, 10 ) } ).then( function ( r ) {
						applySettings( container, r.settings, [] );
						say( t.applied );
					} ).catch( fail );
				} );
				listBox.appendChild( el( 'h4', { text: t.savedScenes } ) );
				listBox.appendChild( el( 'div', { class: 'sc-el-row' }, [ sel, load ] ) );
			} ).catch( function () { say( t.loadFailed ); } );
		}

		// Save, export, import.
		var nameIn = el( 'input', { type: 'text', maxlength: '120', placeholder: t.namePh, 'aria-label': t.saveAs } );
		var saveP = el( 'button', { type: 'button', class: 'elementor-button', text: t.save } );
		saveP.addEventListener( 'click', function () {
			if ( ! nameIn.value.trim() ) { return; }
			rest( '/elementor/scene', 'POST', { settings: currentSettings( container ) } ).then( function ( r ) {
				return rest( '/presets', 'POST', { name: nameIn.value, scene: r.scene } );
			} ).then( function () { nameIn.value = ''; say( t.applied.replace( /.*/, '' ) + t.save + ' ✓' ); refresh(); } ).catch( fail );
		} );
		var saveS = el( 'button', { type: 'button', class: 'elementor-button', text: t.saveScene } );
		saveS.addEventListener( 'click', function () {
			rest( '/elementor/scene', 'POST', { settings: currentSettings( container ) } ).then( function ( r ) {
				return rest( '/scenes/save', 'POST', { title: container.settings.get( 'section_label' ) || '', scene: r.scene } );
			} ).then( function ( r ) { say( r.shortcode ); refresh(); } ).catch( fail );
		} );
		function exporter( kind ) {
			return function () {
				rest( '/elementor/scene', 'POST', { settings: currentSettings( container ) } ).then( function ( r ) {
					var name = container.settings.get( 'section_label' ) || 'Scroll Craft scene';
					return rest( kind === 'json' ? '/scenes/export' : '/scenes/export-html', 'POST', { scene: r.scene, name: name } );
				} ).then( function ( r ) {
					if ( kind === 'json' ) { download( r.filename, 'application/json', r.json ); say( t.exportNote ); } else { download( r.filename, 'text/html', r.html ); say( r.notes.join( ' ' ) ); }
				} ).catch( fail );
			};
		}
		var expJ = el( 'button', { type: 'button', class: 'elementor-button', text: t.exportJson } );
		expJ.addEventListener( 'click', exporter( 'json' ) );
		var expH = el( 'button', { type: 'button', class: 'elementor-button', text: t.exportHtml } );
		expH.addEventListener( 'click', exporter( 'html' ) );
		var paste = el( 'textarea', { rows: '4', 'aria-label': t.importLabel, placeholder: t.importLabel } );
		var imp = el( 'button', { type: 'button', class: 'elementor-button', text: t.import } );
		imp.addEventListener( 'click', function () {
			if ( ! paste.value.trim() ) { return; }
			rest( '/scenes/import', 'POST', { json: paste.value } ).then( function ( r ) {
				paste.value = '';
				var todo = ( r.missing || [] ).map( function ( n ) { return n.label || ( n.filename ? n.role + ' (' + n.filename + ')' : n.role ); } );
				var fonts = r.fonts || [];
				say( r.shortcode + ( todo.length ? ' | ' + t.stillChoose + ' ' + todo.join( '; ' ) : '' ) + ( fonts.length ? ' | ' + t.fontsNamed + ' ' + fonts.join( ', ' ) : '' ) );
				refresh();
			} ).catch( fail );
		} );

		host.appendChild( msg );
		host.appendChild( listBox );
		host.appendChild( el( 'h4', { text: t.saveAs } ) );
		host.appendChild( el( 'div', { class: 'sc-el-row' }, [ nameIn, saveP ] ) );
		host.appendChild( el( 'div', { class: 'sc-el-row' }, [ saveS ] ) );
		host.appendChild( el( 'h4', { text: t.exportJson + ' / ' + t.exportHtml } ) );
		host.appendChild( el( 'p', { class: 'sc-el-desc', text: t.exportNote } ) );
		host.appendChild( el( 'div', { class: 'sc-el-row' }, [ expJ, expH ] ) );
		host.appendChild( el( 'h4', { text: t.import } ) );
		host.appendChild( paste );
		host.appendChild( el( 'div', { class: 'sc-el-row' }, [ imp ] ) );
		refresh();
	}

	// Register once, as soon as Elementor's control classes exist: right away if the editor script has already
	// run (our script is a dependent, so it usually has), otherwise when Elementor announces it is initialising.
	var registered = false;
	function registerOnce() {
		if ( registered || ! window.elementor || ! elementor.modules || ! elementor.modules.controls || ! elementor.modules.controls.Base || typeof elementor.addControlView !== 'function' ) { return; }
		registered = true;
		registerViews();
	}
	registerOnce();
	$( window ).on( 'elementor:init', registerOnce );
}( window.jQuery ) );
