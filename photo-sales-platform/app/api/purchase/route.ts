import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const user = await getSession()

    if (!user) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const { eventId, photoIds, clientEmail, clientName } = await request.json()

    if (!eventId || !photoIds || photoIds.length === 0) {
      return NextResponse.json(
        { error: 'Event ID and photo IDs are required' },
        { status: 400 }
      )
    }

    // Get event details
    const event = await prisma.event.findUnique({
      where: { id: eventId },
    })

    if (!event) {
      return NextResponse.json(
        { error: 'Event not found' },
        { status: 404 }
      )
    }

    // Calculate totals
    const totalAmount = photoIds.length * event.pricePerPhoto
    const platformFee = totalAmount * 0.1 // 10% commission
    const photographerAmount = totalAmount * 0.9 // 90% for photographer

    // Create or get client user
    let clientUser = user
    if (user.role === 'photographer' && clientEmail) {
      // If photographer is testing, create a client user
      const existingClient = await prisma.user.findUnique({
        where: { email: clientEmail },
      })

      if (existingClient) {
        clientUser = existingClient
      } else {
        clientUser = await prisma.user.create({
          data: {
            email: clientEmail,
            name: clientName || 'Client',
            password: 'temp', // Temporary password
            role: 'client',
          },
        })
      }
    }

    // Create purchase
    const purchase = await prisma.purchase.create({
      data: {
        totalAmount,
        platformFee,
        photographerAmount,
        status: 'completed', // Simulated payment
        paymentMethod: 'simulated',
        clientId: clientUser.id,
        eventId,
        items: {
          create: photoIds.map((photoId: string) => ({
            photoId,
            price: event.pricePerPhoto,
          })),
        },
      },
      include: {
        items: {
          include: {
            photo: true,
          },
        },
      },
    })

    return NextResponse.json({ purchase })
  } catch (error) {
    console.error('Purchase error:', error)
    return NextResponse.json(
      { error: 'Failed to create purchase' },
      { status: 500 }
    )
  }
}

export async function GET() {
  try {
    const user = await getSession()

    if (!user) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    let purchases

    if (user.role === 'photographer') {
      // Get purchases for photographer's events
      purchases = await prisma.purchase.findMany({
        where: {
          event: {
            photographerId: user.id,
          },
        },
        include: {
          event: true,
          client: {
            select: {
              name: true,
              email: true,
            },
          },
          items: {
            include: {
              photo: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      })
    } else {
      // Get purchases for client
      purchases = await prisma.purchase.findMany({
        where: {
          clientId: user.id,
        },
        include: {
          event: true,
          items: {
            include: {
              photo: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      })
    }

    return NextResponse.json({ purchases })
  } catch (error) {
    console.error('Get purchases error:', error)
    return NextResponse.json(
      { error: 'Failed to get purchases' },
      { status: 500 }
    )
  }
}
