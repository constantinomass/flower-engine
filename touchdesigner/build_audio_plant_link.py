"""Run inside TouchDesigner's Textport to build and save the Audio Plant signal project."""
import json
import math
import os
import td

PROJECT_PATH = '/Users/mss/audio-plant/touchdesigner/AudioPlantSignal.toe'


def operator_type(*names):
    for name in names:
        value = globals().get(name)
        if value is not None:
            return value
        value = getattr(td, name, None)
        if value is not None:
            return value
    raise RuntimeError('TouchDesigner operator type unavailable: ' + ', '.join(names))


def create(parent_op, type_names, name):
    return parent_op.create(operator_type(*type_names), name)


def set_first_par(operator, names, value):
    for name in names:
        parameter = getattr(operator.par, name, None)
        if parameter is not None:
            try:
                parameter.val = value
            except Exception:
                parameter = value
            return True
    return False


root_network = op('/project1')
if root_network is None:
    root_network = op('/').create(operator_type('baseCOMP'), 'project1')

component_name = 'audio_plant_signal'
suffix = 2
while root_network.op(component_name) is not None:
    component_name = 'audio_plant_signal{}'.format(suffix)
    suffix += 1
network = create(root_network, ('baseCOMP',), component_name)
network.nodeX = 0
network.nodeY = 0

audio_in = create(network, ('audiodeviceinCHOP',), 'audio_input')
audio_in.nodeX = -650
audio_in.nodeY = 250

level = create(network, ('analyzeCHOP',), 'audio_level')
level.nodeX = -430
level.nodeY = 250
level.inputConnectors[0].connect(audio_in)
set_first_par(level, ('function', 'func'), 'rms')

spectrum = create(network, ('audiospectrumCHOP',), 'audio_spectrum')
spectrum.nodeX = -430
spectrum.nodeY = 100
spectrum.inputConnectors[0].connect(audio_in)

signal = create(network, ('constantCHOP',), 'link_signal')
signal.nodeX = -190
signal.nodeY = 250
for index, name in enumerate(('energy', 'bloom', 'wind', 'shock', 'lineScale')):
    set_first_par(signal, ('name{}'.format(index), 'chan{}'.format(index)), name)
    set_first_par(signal, ('value{}'.format(index), 'val{}'.format(index)), 1.0 if name == 'lineScale' else 0.0)

egg_callbacks = create(network, ('textDAT',), 'egg_line_callbacks')
egg_callbacks.nodeX = -190
egg_callbacks.nodeY = -30
egg_callbacks.text = '''import math

def onCook(scriptOp):
    scriptOp.clear()
    signal = op('../link_signal')
    energy = max(0.0, min(2.0, signal['energy'].eval() if signal and signal['energy'] else 0.0))
    bloom = max(0.0, min(2.0, signal['bloom'].eval() if signal and signal['bloom'] else 0.0))
    strips = 20
    segments = 48
    pulse = 1.0 + energy * 0.28 + bloom * 0.18
    for strip in range(strips):
        phi = strip / strips * math.pi * 2.0
        poly = scriptOp.appendPoly(segments + 1, closed=False, addPoints=True)
        for step in range(segments + 1):
            theta = step / segments * math.pi
            y = math.cos(theta)
            fullness = 0.66 + (1.0 - y) * 0.12
            radius = math.sin(theta) ** 0.78 * fullness * pulse
            wobble = math.sin(absTime.seconds * (1.3 + energy * 2.0) + strip * 0.37 + step * 0.18) * energy * 0.035
            poly[step].point.P = ((radius + wobble) * math.cos(phi), y * 1.08 * pulse, (radius + wobble) * math.sin(phi))
    return
'''

geo = create(network, ('geometryCOMP',), 'egg_flower_geo')
geo.nodeX = 100
geo.nodeY = -40
for child in list(geo.children):
    child.destroy()
egg_sop = create(geo, ('scriptSOP',), 'egg_line_strips')
set_first_par(egg_sop, ('callbacks',), egg_callbacks.path)
egg_sop.display = True
egg_sop.render = True

material = create(network, ('constantMAT',), 'signal_material')
material.nodeX = 100
material.nodeY = -210
set_first_par(material, ('colorr',), 0.69)
set_first_par(material, ('colorg',), 1.0)
set_first_par(material, ('colorb',), 0.48)
set_first_par(material, ('blendmode',), 'add')
set_first_par(geo, ('material',), material.path)

camera = create(network, ('cameraCOMP',), 'camera')
camera.nodeX = 330
camera.nodeY = 140
set_first_par(camera, ('tz',), 5.2)

light = create(network, ('lightCOMP',), 'light')
light.nodeX = 330
light.nodeY = 20
set_first_par(light, ('tx',), 2.0)
set_first_par(light, ('ty',), 3.0)
set_first_par(light, ('tz',), 4.0)

render = create(network, ('renderTOP',), 'egg_flower_render')
render.nodeX = 580
render.nodeY = 80
set_first_par(render, ('camera',), camera.path)
set_first_par(render, ('geometry',), geo.path)
set_first_par(render, ('resolutionw', 'resw'), 1280)
set_first_par(render, ('resolutionh', 'resh'), 720)
render.display = True

web_callbacks = create(network, ('textDAT',), 'websocket_callbacks')
web_callbacks.nodeX = -190
web_callbacks.nodeY = -260
web_callbacks.text = '''import json

def onHTTPRequest(webServerDAT, request, response):
    response['statusCode'] = 200
    response['statusReason'] = 'OK'
    response['data'] = 'Audio Plant TouchDesigner link'
    return response

def onWebSocketOpen(webServerDAT, client, uri):
    return

def onWebSocketClose(webServerDAT, client):
    return

def onWebSocketReceiveText(webServerDAT, client, data):
    try:
        packet = json.loads(data)
        if packet.get('type') not in ('audio_frame', 'hello'):
            return
        if packet.get('type') == 'hello':
            response = {'type': 'flower_signal', 'bloom': 0, 'wind': 0, 'shock': 0, 'lineScale': 1}
        else:
            energy = max(0.0, min(1.0, float(packet.get('energy', 0))))
            transient = max(0.0, min(1.0, float(packet.get('transient', 0))))
            high = max(0.0, min(1.0, float(packet.get('high', 0))))
            beat = max(0.0, min(1.0, float(packet.get('beat', 0))))
            values = (energy, max(energy, beat), high * 0.8, transient, 1.0 + energy * 0.24)
            names = ('energy', 'bloom', 'wind', 'shock', 'lineScale')
            target = op('../link_signal')
            for index, value in enumerate(values):
                setattr(target.par, 'value{}'.format(index), value)
            response = {'type': 'flower_signal', 'bloom': values[1], 'wind': values[2], 'shock': values[3], 'lineScale': values[4]}
        webServerDAT.webSocketSendText(client, json.dumps(response))
    except Exception as error:
        debug('Audio Plant link:', error)
    return

def onWebSocketReceiveBinary(webServerDAT, client, data):
    return
'''

web_server = create(network, ('webserverDAT', 'webServerDAT'), 'audio_plant_websocket')
web_server.nodeX = 90
web_server.nodeY = -330
set_first_par(web_server, ('port',), 9980)
set_first_par(web_server, ('callbacks',), web_callbacks.path)
set_first_par(web_server, ('active',), True)

os.makedirs(os.path.dirname(PROJECT_PATH), exist_ok=True)
save_path = PROJECT_PATH
save_suffix = 2
while os.path.exists(save_path):
    save_path = os.path.splitext(PROJECT_PATH)[0] + '_{}'.format(save_suffix) + '.toe'
    save_suffix += 1
project.save(save_path)
ui.messageBox('Audio Plant', 'Created {}\nWebSocket: ws://127.0.0.1:9980'.format(os.path.basename(save_path)))
