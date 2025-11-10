'use client'

import { useEffect, useState, use } from 'react'
import * as faceapi from 'face-api.js'

interface Event {
  id: string
  name: string
  date: string
  pricePerPhoto: number
  photographer: {
    name: string
  }
  _count: {
    photos: number
  }
}

interface PhotoMatch {
  photo: {
    id: string
    filename: string
    path: string
  }
  similarity: number
  distance: number
}

export default function EventPage({ params }: { params: Promise<{ shareLink: string }> }) {
  const resolvedParams = use(params)
  const [event, setEvent] = useState<Event | null>(null)
  const [modelsLoaded, setModelsLoaded] = useState(false)
  const [searching, setSearching] = useState(false)
  const [matches, setMatches] = useState<PhotoMatch[]>([])
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set())
  const [showCheckout, setShowCheckout] = useState(false)
  const [clientInfo, setClientInfo] = useState({ name: '', email: '' })

  useEffect(() => {
    loadModels()
    fetchEvent()
  }, [])

  const loadModels = async () => {
    try {
      await faceapi.nets.ssdMobilenetv1.loadFromUri('/models')
      await faceapi.nets.faceLandmark68Net.loadFromUri('/models')
      await faceapi.nets.faceRecognitionNet.loadFromUri('/models')
      setModelsLoaded(true)
    } catch (error) {
      console.error('Failed to load face-api models:', error)
    }
  }

  const fetchEvent = async () => {
    try {
      const response = await fetch(`/api/events/link/${resolvedParams.shareLink}`)
      if (response.ok) {
        const data = await response.json()
        setEvent(data.event)
      }
    } catch (error) {
      console.error('Failed to fetch event:', error)
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !modelsLoaded || !event) return

    setSearching(true)
    setMatches([])

    try {
      const img = await faceapi.bufferToImage(file)
      const detection = await faceapi
        .detectSingleFace(img)
        .withFaceLandmarks()
        .withFaceDescriptor()

      if (!detection) {
        alert('Nenhum rosto detectado na imagem. Por favor, envie uma foto clara do seu rosto.')
        setSearching(false)
        return
      }

      const descriptor = Array.from(detection.descriptor)

      const response = await fetch('/api/face-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          faceDescriptor: descriptor,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setMatches(data.matches)
        
        if (data.matches.length === 0) {
          alert('Nenhuma foto sua foi encontrada neste evento.')
        }
      }
    } catch (error) {
      console.error('Face search failed:', error)
      alert('Erro ao buscar fotos. Tente novamente.')
    } finally {
      setSearching(false)
    }
  }

  const togglePhotoSelection = (photoId: string) => {
    const newSelection = new Set(selectedPhotos)
    if (newSelection.has(photoId)) {
      newSelection.delete(photoId)
    } else {
      newSelection.add(photoId)
    }
    setSelectedPhotos(newSelection)
  }

  const handleCheckout = async () => {
    if (!event || selectedPhotos.size === 0) return

    try {
      const response = await fetch('/api/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          photoIds: Array.from(selectedPhotos),
          clientEmail: clientInfo.email,
          clientName: clientInfo.name,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        alert('Compra realizada com sucesso! Você pode baixar suas fotos agora.')
        
        // Download photos
        data.purchase.items.forEach((item: { photo: { path: string, filename: string } }) => {
          const link = document.createElement('a')
          link.href = item.photo.path
          link.download = item.photo.filename
          link.click()
        })

        setShowCheckout(false)
        setSelectedPhotos(new Set())
      }
    } catch (error) {
      console.error('Purchase failed:', error)
      alert('Erro ao processar compra. Tente novamente.')
    }
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Carregando evento...</div>
      </div>
    )
  }

  const totalPrice = selectedPhotos.size * event.pricePerPhoto

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-indigo-600">PhotoMatch</h1>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
          <h2 className="text-3xl font-bold text-gray-900 mb-2">{event.name}</h2>
          <p className="text-gray-600 mb-4">
            Por {event.photographer.name} • {new Date(event.date).toLocaleDateString('pt-BR')}
          </p>
          <div className="flex items-center space-x-6 text-sm text-gray-600">
            <span>{event._count.photos} fotos disponíveis</span>
            <span>R$ {event.pricePerPhoto.toFixed(2)} por foto</span>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
          <h3 className="text-2xl font-bold text-gray-900 mb-4">
            Encontre suas fotos
          </h3>
          <p className="text-gray-600 mb-6">
            Envie uma foto clara do seu rosto e nosso sistema encontrará automaticamente 
            todas as fotos onde você aparece.
          </p>

          {!modelsLoaded && (
            <div className="bg-yellow-50 text-yellow-800 p-4 rounded-lg mb-4">
              Carregando sistema de reconhecimento facial...
            </div>
          )}

          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              disabled={!modelsLoaded || searching}
              className="hidden"
              id="face-upload"
            />
            <label
              htmlFor="face-upload"
              className="cursor-pointer inline-block bg-indigo-600 text-white px-8 py-3 rounded-lg hover:bg-indigo-700 font-medium disabled:opacity-50"
            >
              {searching ? 'Buscando...' : 'Enviar Foto do Rosto'}
            </label>
            <p className="text-gray-600 mt-2 text-sm">
              Use uma selfie ou foto clara do seu rosto
            </p>
          </div>
        </div>

        {matches.length > 0 && (
          <>
            <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-bold text-gray-900">
                  Fotos Encontradas ({matches.length})
                </h3>
                {selectedPhotos.size > 0 && (
                  <button
                    onClick={() => setShowCheckout(true)}
                    className="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 font-medium"
                  >
                    Comprar {selectedPhotos.size} foto{selectedPhotos.size > 1 ? 's' : ''} - R$ {totalPrice.toFixed(2)}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {matches.map((match) => (
                  <div
                    key={match.photo.id}
                    className={`relative cursor-pointer rounded-lg overflow-hidden ${
                      selectedPhotos.has(match.photo.id) ? 'ring-4 ring-indigo-600' : ''
                    }`}
                    onClick={() => togglePhotoSelection(match.photo.id)}
                  >
                    <img
                      src={match.photo.path}
                      alt={match.photo.filename}
                      className="w-full h-48 object-cover"
                    />
                    <div className="absolute top-2 right-2">
                      {selectedPhotos.has(match.photo.id) ? (
                        <div className="bg-indigo-600 text-white rounded-full w-8 h-8 flex items-center justify-center">
                          ✓
                        </div>
                      ) : (
                        <div className="bg-white bg-opacity-80 rounded-full w-8 h-8 flex items-center justify-center">
                          +
                        </div>
                      )}
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white p-2 text-xs">
                      {(match.similarity * 100).toFixed(0)}% match
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {showCheckout && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl p-8 max-w-md w-full">
              <h3 className="text-2xl font-bold text-gray-900 mb-4">Finalizar Compra</h3>
              
              <div className="mb-6">
                <p className="text-gray-600 mb-2">
                  {selectedPhotos.size} foto{selectedPhotos.size > 1 ? 's' : ''} selecionada{selectedPhotos.size > 1 ? 's' : ''}
                </p>
                <p className="text-2xl font-bold text-gray-900">
                  Total: R$ {totalPrice.toFixed(2)}
                </p>
              </div>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    value={clientInfo.name}
                    onChange={(e) => setClientInfo({ ...clientInfo, name: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={clientInfo.email}
                    onChange={(e) => setClientInfo({ ...clientInfo, email: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="bg-blue-50 text-blue-800 p-3 rounded-lg mb-6 text-sm">
                Pagamento simulado. Em produção, aqui seria integrado um gateway de pagamento real.
              </div>

              <div className="flex space-x-4">
                <button
                  onClick={handleCheckout}
                  disabled={!clientInfo.name || !clientInfo.email}
                  className="flex-1 bg-green-600 text-white py-3 rounded-lg hover:bg-green-700 font-medium disabled:opacity-50"
                >
                  Confirmar Compra
                </button>
                <button
                  onClick={() => setShowCheckout(false)}
                  className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg hover:bg-gray-300 font-medium"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
